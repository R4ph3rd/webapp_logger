
// import * as THREE from "three";

// export interface ThreeJSContext {
//     scene: THREE.Scene;
//     camera: THREE.Camera;
//     domElement: HTMLElement;
//     raycaster: THREE.Raycaster;
// }

export type CanvasEventData = Record<string, any> & { date: string };




export class CanvasLogger {
    public canvasEvents: CanvasEventData[] = [];
    public bufferSize = 10;
    // public threeCtx?: ThreeJSContext;
    // private pointer = new THREE.Vector2();
    private flushFn: (logsType: string, body: any) => Promise<void>;

    private stateMap: Record<string, any> = {};

    constructor(flushFn: (logsType: string, body: any) => Promise<void>, threeCtx?: ThreeJSContext) {
        this.flushFn = flushFn;
        this.threeCtx = threeCtx;
    }

    flush() {
        if (!this.canvasEvents.length) return;
        this.flushFn('canvas', this.canvasEvents)
            .then(() => {
                this.canvasEvents = [];
            })
            .catch((err) => {
                console.error('Error flushing canvas logs:', err);
            });
    }

    flushNow() {
        this.flush();
    }

    log(data: CanvasEventData) {
        console.log("Canvas log:", data);
        this.canvasEvents.push(data);
        if (this.canvasEvents.length >= this.bufferSize) this.flush();
    }

    public handleCanvasClick = (event: MouseEvent) => {
        const date = new Date().toISOString();

        if (this.threeCtx) {
            const { scene, camera, domElement, raycaster } = this.threeCtx;
            const rect = domElement.getBoundingClientRect();
            const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            this.pointer.set(x, y);
            raycaster.setFromCamera(this.pointer, camera);
            const hits = raycaster.intersectObjects(scene.children, true);
            const hit = hits.length ? hits[0] : null;

            const hitInfo = hit
                ? {
                    objectId: hit.object.id,
                    objectName: hit.object.name || "unnamed",
                    point: [hit.point.x, hit.point.y, hit.point.z] as [number, number, number],
                }
                : null;

            this.log({
                event: "canvas-click",
                date,
                screenX: event.screenX,
                screenY: event.screenY,
                normalized: { x, y },
                hit: hitInfo,
            });
        } else {
            const target = event.target as HTMLElement;
            const svgElement = target.closest("svg");

            if (target instanceof SVGGraphicsElement) {
                const bbox = (target as SVGGraphicsElement).getBBox?.();
                const label = target.getAttribute("id") || target.getAttribute("class") || target.tagName;

                this.log({
                    event: "canvas-click",
                    date,
                    screenX: event.screenX,
                    screenY: event.screenY,
                    label,
                    bbox,
                    element: {
                        tag: target.tagName,
                        id: target.id,
                        classes: Array.from(target.classList),
                    },
                });
            }


            
        }
    };


    private snapshotObject(obj: any) {
        if (!this.threeCtx) {
            return {
              tag: obj.tagName,
              id: obj.id,
              class: Array.from(obj.classList),
              bbox: obj.getBBox?.(),
              attributes: obj.getAttributeNames().reduce((acc :any, name : any) => {
                acc[name] = obj.getAttribute(name);
                return acc;
              }, {} as Record<string, string>),
            };
          }

        const geom = (obj as any).geometry as THREE.BufferGeometry | undefined;
        const mat = (obj as any).material as THREE.Material | undefined;

        // full geometry dump (parameters, attributes, index, userData, etc.)
        const geometryInfo = geom
            ? geom.toJSON()
            : null;

        // full material dump (type, uniforms, textures, userData, etc.)
        // toJSON() returns { metadata, geometries, materials, textures }.
        // we only want the one material’s entry:
        let materialInfo: any = null;
        if (mat) {
            const json = (mat as any).toJSON();
            materialInfo = Array.isArray(json.materials)
                ? json.materials[0]
                : json;
        }

        return {
            uuid: obj.uuid,
            name: obj.name,
            type: obj.type,
            position: obj.position.toArray(),
            rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
            scale: obj.scale.toArray(),
            geometry: geometryInfo,
            material: materialInfo
        };
    }



    public handleCanvasEvents = (changeOrObj: any, eventType?: "objectAdded" | "objectChanged" | "objectRemoved") => {
        // tldraw
        if (changeOrObj?.changes) {
            const { added, updated, removed } = changeOrObj.changes;

            Object.values(added).forEach((record: any) => {
                if (record.typeName === 'shape') {
                    this.log({
                        event: 'creation',
                        date: new Date().toISOString(),
                        ...(record as Record<string, any>),
                    });
                }
            });

            (Object.values(updated) as [any, any][]).forEach(([from, to]) => {
                if (from.id.startsWith('shape') && to.id.startsWith('shape')) {
                    this.log({
                        event: 'update',
                        date: new Date().toISOString(),
                        from,
                        to
                    });
                }
            });

            Object.values(removed).forEach((record: any) => {
                if (record.typeName === 'shape') {
                    this.log({
                        event: 'deletion',
                        date: new Date().toISOString(),
                        ...(record as Record<string, any>),
                    });
                }
            });
            return;
        } else {
            // Three.js
            if (eventType && changeOrObj?.uuid) {
                const obj: THREE.Object3D = changeOrObj;
                const now = new Date().toISOString();

                if (eventType === "objectAdded") {
                    const snapshot = this.snapshotObject(obj);
                    this.stateMap[obj.uuid] = snapshot;
                    this.log({ event: "objectAdded", date: now, snapshot });
                }

                else if (eventType === "objectChanged") {
                    const prev = this.stateMap[obj.uuid];
                    const next = this.snapshotObject(obj);

                    // if this is the very first change for this object, treat it as creation
                    if (!prev) {
                        this.stateMap[obj.uuid] = next;
                        this.log({ event: "objectAdded", date: now, snapshot: next });
                    } else {
                        this.log({ event: "objectChanged", date: now, from: prev, to: next });
                        this.stateMap[obj.uuid] = next;
                    }
                }

                else if (eventType === "objectRemoved") {
                    const prev = this.stateMap[obj.uuid];
                    this.log({ event: "objectRemoved", date: now, snapshot: prev });
                    delete this.stateMap[obj.uuid];
                }

                return;
            }
        }

        // fallback
        console.warn(
            "CanvasLogger.handleCanvasEvents: unrecognized payload",
            changeOrObj,
            eventType
        );
    }

}
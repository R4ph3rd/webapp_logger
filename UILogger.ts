export type UILogData = {
    name: string;
    uiType: string;
    data: object;
    hierarchy?: string;
    date: string;
    position?: {
        parentRelative: { x: number; y: number; };
        global: {
            pixels: { x: number; y: number; };
            relative: { x: number; y: number; };
        };
    };
    screenshot?: string;
};

export class UILogger {
    uiEvents: UILogData[] = [];
    bufferSize = 10; // send logs in batches of 10
    flushFn: (logsType: string, body: any) => Promise<void>;

    constructor(flushFn: (logsType: string, body: any) => Promise<void>) {
        this.flushFn = flushFn;
    }

    flush() {
        if (!this.uiEvents.length) return;
        this.flushFn('ui', this.uiEvents)
            .then(() => {
                this.uiEvents = [];
            })
            .catch((err) => {
                console.error('Error flushing UI logs:', err);
            });
    }

    flushNow() {
        this.flush();
    }

    log(data: UILogData) {
        console.log("UI Log:", data);
        this.uiEvents.push(data);
        if (this.uiEvents.length >= this.bufferSize) {
            this.flush();
        }
    }


    findLabel(el: HTMLElement): string {
        // Check previous sibling span
        const prev = el.previousElementSibling;
        if (prev && prev.tagName === 'SPAN' && prev.textContent) {
            return prev.textContent.trim();
        }

        // Try parent .Row or .Panel wrapper
        const parent = el.closest('.Row, .Panel, label');
        if (parent) {
            const span = parent.querySelector('span, .Label');
            if (span && span.textContent) {
                return span.textContent.trim();
            }
        }

        return '';
    }

    findContextHierarchy(el: HTMLElement): string[] {
        const hierarchy: string[] = [];

        let current: HTMLElement | null = el;
        while (current && current !== document.body) {
            if (current.id) hierarchy.unshift(`#${current.id}`);
            else if (current.classList.length > 0) {
                hierarchy.unshift(`.${current.classList[0]}`);
            }
            current = current.parentElement;
        }

        return hierarchy;
    }

    findFirstPositionedParent(el: HTMLElement): HTMLElement | null {
        let current = el.parentElement;
        while (current && current !== document.body) {
            const rect = current.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) return current;
            current = current.parentElement;
        }
        return null;
    }
    

    handleGenericUiEvent = (event: Event) => {
        const target = event.target as HTMLElement;
        const mouseEvent = event as MouseEvent;

        if (!target || !(target instanceof HTMLElement)) return;

        const label = this.findLabel(target);
        const context = this.findContextHierarchy(target);

        const parent = this.findFirstPositionedParent(target);
        let parentRelative = { x: 0, y: 0 };

        if (parent) {
            const parentRect = parent.getBoundingClientRect();
            parentRelative = {
                x: (mouseEvent.clientX - parentRect.left) / parentRect.width,
                y: (mouseEvent.clientY - parentRect.top) / parentRect.height
            };
        }

        const logData = {
            name: label || target.id || (target.tagName + Array.from(target.classList).join('-')),
            date: new Date().toISOString(),
            uiType: this.guessUiType(target) || '',
            data: {
                tag: target.tagName,
                id: target.id,
                classes: Array.from(target.classList),
                value: (target as HTMLInputElement).value || '',
                checked: (target as HTMLInputElement).checked ?? undefined,
            },
            label,
            hierarchy: context.join(' / '),
            position: {
                parentRelative,
                global: {
                    pixels: {
                        x: mouseEvent.screenX,
                        y: mouseEvent.screenY
                    },
                    relative: {
                        x: mouseEvent.clientX / window.innerWidth,
                        y: mouseEvent.clientY / window.innerHeight,
                    }
                }
            }
        };

        this.log(logData);
    };


    handleUiEvent = (name: string, data: any) => {
        const logData: UILogData = {
            name,
            data,
            uiType: 'undefined',
            hierarchy: data?.hierarchy || [],
            date: new Date().toISOString(),
        };

        this.log(logData);
    }

    private guessUiType(element: HTMLElement): string | null {
        const uiTypes = ["button", "dropdown", "canvas", "slider", "checkbox", "textbox", "menu", "numerical-input", "color-picker", "radio"];

        // check if any class name hints at one of our UI types.
        for (const type of uiTypes) {
            if (Array.from(element.classList).some(cl => cl.toLowerCase().includes(type))) {
                return type;
            }
        }

        // or tag names or intput types.
        const tagName = element.tagName.toUpperCase();
        if (tagName === "BUTTON") {
            return "button";
        }
        if (tagName === "CANVAS") {
            return "canvas";
        }
        if (tagName === "SELECT") {
            return "dropdown";
        }
        if (tagName === "INPUT") {
            const inputType = element.getAttribute("type")?.toLowerCase();
            if (inputType === "checkbox") {
                return "checkbox";
            }
            if (inputType === "radio") {
                return "radio";
            }
            if (inputType === "text") {
                return "textbox";
            }
            if (inputType === "number") {
                return "numerical-input";
            }
            if (inputType === "color") {
                return "color-picker";
            }
            if (inputType === "range") {
                return "slider";
            }
        }
        return null;
    }

    // optional listener for architectures using data-testid
    handleAttributedUI = (event: MouseEvent) => {
        const target = event.target as HTMLElement;
        const testId = target?.getAttribute("data-testid");

        const isProbablyIcon = Array.from(target.classList).some(className => className.includes("icon"));

        if (testId || isProbablyIcon) {
            const hierarchy: string[] = [];
            let el: HTMLElement | null = target;
            let parent: HTMLElement | null = null;
            while (el) {
                const tid = el.getAttribute("data-testid");
                if (tid) hierarchy.unshift(tid);
                el = el.parentElement;
                if (!parent) parent = el;
            }

            let uiType = this.guessUiType(target) || '';
            // if not found on the target, check its direct parent.
            if (!uiType && target.parentElement) {
                uiType = this.guessUiType(target.parentElement) || '';
            }


            if (testId || (isProbablyIcon && hierarchy.length > 0)) {
                const logData: UILogData = {
                    name: testId || (hierarchy.length ? hierarchy[hierarchy.length - 1] : 'unknown'),
                    uiType,
                    hierarchy: hierarchy.join('/'),
                    date: new Date().toISOString(),
                    data: {
                        uiId: testId ? target.id : parent?.id,
                        uiTagName: testId ? target.tagName : parent?.tagName,
                        uiClasses: testId ? Array.from(target.classList) : Array.from(parent?.classList || []),
                        title: testId ? target.title : parent?.title,
                        'data-value': testId ? target.getAttribute("data-value") : parent?.getAttribute("data-value"),
                        'aria-label': testId ? target.getAttribute("aria-label") : parent?.getAttribute("aria-label")
                    },
                    position: {
                        parentRelative: parent ? {
                            x: (event.clientX - parent.getBoundingClientRect().left) / parent.getBoundingClientRect().width,
                            y: (event.clientY - parent.getBoundingClientRect().top) / parent.getBoundingClientRect().height,
                        } : { x: 0, y: 0 },
                        global: {
                            pixels: { x: event.screenX, y: event.screenY },
                            relative: {
                                x: event.clientX / window.screen.width,
                                y: event.clientY / window.screen.height,
                            },
                        }
                    }
                };



                console.log(event)
                this.log(logData);
            }

        }
    };
}
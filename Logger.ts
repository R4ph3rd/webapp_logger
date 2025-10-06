import { UILogger } from "./UILogger.js";
import { CanvasLogger, ThreeJSContext } from "./CanvasLogger.js";
import { InputLogger } from "./InputLogger.js";

const backendURL = 'http://localhost:9090';
const url = new URL(window.location.href);
const participantId = url.searchParams.get('participantId') || 'unknown';
const task = url.pathname.split('/').filter(Boolean).at(-1) || 'unknown';

export interface LoggerOptions {
    attachInputClickListener?: boolean;
}
  
export class Logger {
    uiLogger: UILogger;
    canvasLogger: CanvasLogger;
    inputLogger: InputLogger;
    
    constructor(threeContext?: ThreeJSContext) {
        const flushFn = this.flush.bind(this);
        this.uiLogger = new UILogger(flushFn);
        this.canvasLogger = new CanvasLogger(flushFn,threeContext);
        this.inputLogger = new InputLogger(flushFn);
    }

    async flush(logsType: string, logs: any): Promise<void>  {
        const finalURL = backendURL + '/api/logs?logsType=' + encodeURIComponent(logsType) + '&participantId=' + encodeURIComponent(participantId) + '&task=' + encodeURIComponent(task);

        console.log(finalURL)

        fetch(finalURL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({participantId, logs}),
        })
        .then((response) => {
            if (response.ok) {
            console.log('Logs sent successfully');
            } else {
                response.text().then(t => console.error('Failed to send logs --', t));
            }
        })
        .catch((err) => {
            console.error('Error sending logs', err);
        });
    }

    async flushNow() { // manual flush if needed-
        await this.flush('ui', this.uiLogger.uiEvents).then(() => {
            this.uiLogger.uiEvents = [];
        });

        await this.flush('canvas', this.canvasLogger.canvasEvents).then(() => {
            this.canvasLogger.canvasEvents = [];
        });

        await this.flush('input', this.inputLogger.inputEvents).then(() => {
            this.inputLogger.inputEvents = [];
          });
    }

    init(options: LoggerOptions = { attachInputClickListener: false }) {
        // Always attach global mouse and keyboard events.
        document.addEventListener("mousemove", this.inputLogger.handleMouseEvent);
        document.addEventListener("mousedown", this.inputLogger.handleMouseEvent);
        document.addEventListener("mouseup", this.inputLogger.handleMouseEvent);
        document.addEventListener("keydown", this.inputLogger.handleKeyboardEvent);
        document.addEventListener("keyup", this.inputLogger.handleKeyboardEvent);
    
        // Optionally attach the click listener for elements with data-testid.
        if (options.attachInputClickListener) {
          document.addEventListener("click", this.uiLogger.handleAttributedUI);
          document.addEventListener("drag", this.uiLogger.handleAttributedUI);
        }

        this.sendMetadataStart({
            screenWidth: window.innerWidth,
            screenHeight: window.innerHeight,
            browser: navigator.userAgent,
            participantId,
            timeStarted: new Date().toISOString()
        });
    }

        
    async sendMetadataStart(metadata: {
        screenWidth: number;
        screenHeight: number;
        browser: string;
        participantId: string;
        timeStarted: string;
    }): Promise<void> {
        const url = backendURL + '/api/metadata';
        try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(metadata),
        });
        if (response.ok) {
            console.log('Metadata (start) sent successfully');
        } else {
            console.error('Failed to send start metadata', response.statusText);
        }
        } catch (err) {
        console.error('Error sending start metadata', err);
        }
    }

    // updates metadata when the experiment ends
    async updateMetadataEnd(timeEnd: string): Promise<void> {
        const url = backendURL + '/api/metadata';
        try {
        const response = await fetch(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ participantId, timeEnd }),
        });
        if (response.ok) {
            console.log('Metadata (end) updated successfully');
        } else {
            console.error('Failed to update end metadata', response.statusText);
        }
        } catch (err) {
        console.error('Error updating end metadata', err);
        }
    }
}
  
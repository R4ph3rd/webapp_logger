export type MouseEventData = {
    type: string;
    mousePos: { x: number; y: number };
    timestamp: number;
    date: string;
};

export type InputLogData = {
    eventType: string; // e.g., "mousemove", "mousedown", "mouseup", "dragstart", "dragging", "drop", "keydown", etc.
    details: any;
    timestamp: number;
    date: string;
};
  


// Input logger: logs general user input events (mouse and keyboard)
export class InputLogger {
    inputEvents: InputLogData[] = [];
    bufferSize = 30;
    flushFn: (logsType: string, body: any) => Promise<void>;

    private dragStart: { x: number; y: number } | null = null;
    private isDragging: boolean = false;
    private dragThreshold: number = 10; // pixels
  
    constructor(flushFn: (logsType: string, body: any) => Promise<void>) {
      this.flushFn = flushFn;
    }
  
    flush() {
        if (!this.inputEvents.length) return;
        this.flushFn('input', this.inputEvents)
            .then(() => {
            this.inputEvents = [];
            })
            .catch((err) => {
            console.error('Error flushing input logs:', err);
            });
    }
  
    flushNow() {
        this.flush();
    }
  
    log(data: InputLogData) {
    //   console.log("Input Log:", data);
      this.inputEvents.push(data);
      if (this.inputEvents.length >= this.bufferSize) {
        this.flush();
      }
    }
  
    handleMouseEvent = (event: MouseEvent) => {
        const baseLogData: InputLogData = {
          eventType: event.type,
          details: { mousePos: { x: event.clientX, y: event.clientY } },
          timestamp: Date.now(),
          date: new Date().toISOString(),
        };
    
        if (event.type === "mousedown") {
          this.dragStart = { x: event.clientX, y: event.clientY };
          this.isDragging = false;
          this.log(baseLogData);
        } else if (event.type === "mousemove") {
            if (this.dragStart) {
                const dx = event.clientX - this.dragStart.x;
                const dy = event.clientY - this.dragStart.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                if (distance > this.dragThreshold && !this.isDragging) {
                    this.isDragging = true;

                    // log dragstart event once when threshold is exceeded
                    this.log({
                        eventType: "dragstart",
                        details: { start: this.dragStart, current: { x: event.clientX, y: event.clientY } },
                        timestamp: Date.now(),
                        date: new Date().toISOString(),
                    });
                }
                if (this.isDragging) {
                    this.log({
                        eventType: "dragging",
                        details: { current: { x: event.clientX, y: event.clientY } },
                        timestamp: Date.now(),
                        date: new Date().toISOString(),
                    });
                } else {
                    // if not dragging, log the normal mousemove event
                    this.log(baseLogData);
                }
            } else {
                this.log(baseLogData);
            }
        } else if (event.type === "mouseup") {
            if (this.isDragging && this.dragStart) {
                //  if drag was in progress, then drop
                this.log({
                eventType: "drop",
                details: { start: this.dragStart, end: { x: event.clientX, y: event.clientY } },
                timestamp: Date.now(),
                date: new Date().toISOString(),
                });
            } else {
                this.log(baseLogData);
            }
            this.dragStart = null;
            this.isDragging = false;
        }
    };
  
    handleKeyboardEvent = (event: KeyboardEvent) => {
        const logData: InputLogData = {
            eventType: event.type,
            details: { key: event.key, code: event.code },
            timestamp: Date.now(),
            date: new Date().toISOString(),
        };
        this.log(logData);
    }
}
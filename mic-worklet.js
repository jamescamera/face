// Buffer small mono packets on the audio thread. Output is always silent.
class PortraitMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Float32Array(1024);
    this.used = 0;
  }
  process(inputs) {
    const input = inputs[0][0];
    if (input) {
      for (const sample of input) {
        this.chunk[this.used++] = sample;
        if (this.used === this.chunk.length) {
          this.port.postMessage(this.chunk, [this.chunk.buffer]);
          this.chunk = new Float32Array(1024);
          this.used = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('portrait-mic', PortraitMic);

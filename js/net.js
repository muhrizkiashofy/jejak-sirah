"use strict";
window.Sirah = window.Sirah || {};

/* Kerangka multiplayer: diam pada file:// atau bila URL kosong */
Sirah.Net = {
  ws: null,
  peers: new Map(),
  connect(url) {
    if (location.protocol === "file:" || !url) return;
    this.ws = new WebSocket(url);
  },
  sendState(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(payload));
  }
};

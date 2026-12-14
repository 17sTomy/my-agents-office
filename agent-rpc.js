"use strict";

const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");

class AgentRpc {
  constructor(command, args, { cwd, jsonrpc, onEvent, onRequest, onExit }) {
    this.jsonrpc = jsonrpc ? { jsonrpc: "2.0" } : {};
    this.sequence = 0;
    this.pending = new Map();
    const env = { ...process.env };
    delete env.CODEX_THREAD_ID;
    this.child = spawn(command, args, { cwd, env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    this.child.stdin.on("error", () => {});
    this.child.stderr.resume();
    createInterface({ input: this.child.stdout }).on("line", (line) => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.method && message.id !== undefined) {
        onRequest(message);
        return;
      }
      if (message.method) {
        onEvent(message.method, message.params || {});
        return;
      }
      const call = this.pending.get(message.id);
      if (!call) return;
      this.pending.delete(message.id);
      clearTimeout(call.timer);
      if (message.error) call.reject(new Error(message.error.message || "Falló la operación del agente."));
      else call.resolve(message.result);
    });
    const exited = (error) => {
      if (this.closed) return;
      this.closed = true;
      for (const call of this.pending.values()) {
        clearTimeout(call.timer);
        call.reject(error);
      }
      this.pending.clear();
      onExit(error);
    };
    this.child.on("error", exited);
    this.child.on("exit", (code) => exited(new Error("El proceso del agente se cerró (código " + code + ").")));
  }

  send(message) {
    if (!this.closed && this.child.stdin.writable) {
      this.child.stdin.write(JSON.stringify({ ...this.jsonrpc, ...message }) + "\n");
    }
  }

  call(method, params, timeout = 30000) {
    if (this.closed) return Promise.reject(new Error("El agente ya está desconectado."));
    return new Promise((resolve, reject) => {
      const id = ++this.sequence;
      const timer = timeout ? setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("El agente no respondió a " + method + "."));
      }, timeout) : null;
      this.pending.set(id, { resolve, reject, timer });
      this.send({ method, params, id });
    });
  }

  close() {
    if (!this.closed) this.child.stdin.end();
  }

  terminate() {
    if (!this.closed) this.child.kill();
  }
}

module.exports = { AgentRpc };

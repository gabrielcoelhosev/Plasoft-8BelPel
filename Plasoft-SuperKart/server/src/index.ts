/**
 * Servidor do Plasoft Superkart.
 * - WebSocket do Colyseus na porta 2567, escutando em toda a rede (0.0.0.0).
 * - Se o cliente já foi compilado (client/dist), serve o jogo na mesma porta:
 *   os amigos só precisam abrir http://IP_DO_HOST:2567
 */
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import express from "express";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SERVER_PORT } from "@plasoft/shared";
import { RaceRoom } from "./RaceRoom.js";

const port = Number(process.env.PORT) || SERVER_PORT;
const here = dirname(fileURLToPath(import.meta.url));
const clientDist = resolve(here, "../../client/dist");

const transport = new WebSocketTransport();
const app = transport.getExpressApp();
const hasClient = existsSync(clientDist);
if (hasClient) app.use(express.static(clientDist));

const server = new Server({ transport });
server.define("race", RaceRoom);

await server.listen(port, "0.0.0.0");

const ips = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && i.family === "IPv4" && !i.internal)
  .map((i) => i!.address);

console.log("\n🏁 Plasoft Superkart: servidor no ar!");
console.log(`   Porta do jogo: ${port}`);
if (hasClient) {
  console.log("   Abra no navegador:");
  console.log(`     Neste PC:      http://localhost:${port}`);
  for (const ip of ips) console.log(`     Na rede (LAN): http://${ip}:${port}`);
} else {
  console.log("   (modo dev: o jogo fica no Vite, porta 5173)");
  for (const ip of ips) console.log(`     Na rede (LAN): http://${ip}:5173`);
}
console.log("");

import { OngekiNetAdapter } from "maidraw-gcm-net-adapter/ongeki";
import { otogedb } from "./database";

export const gcmNet = new OngekiNetAdapter({ database: otogedb });

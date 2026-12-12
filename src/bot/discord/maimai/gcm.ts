import { MaimaiDxNetAdapter, MaimaiDxNetEngAdapter } from "maidraw-gcm-net-adapter/maimai";
import { otogedb, otogedbIntl } from "./database";

export const gcmNet = new MaimaiDxNetAdapter({ database: otogedb });
export const gcmNetIntl = new MaimaiDxNetEngAdapter({ database: otogedbIntl });

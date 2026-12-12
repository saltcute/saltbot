import { ChunithmNetAdapter, ChunithmNetEngAdapter } from "maidraw-gcm-net-adapter/chunithm";
import { otogedb, otogedbIntl } from "./database";

export const gcmNet = new ChunithmNetAdapter({ database: otogedb });
export const gcmNetIntl = new ChunithmNetEngAdapter({ database: otogedbIntl });

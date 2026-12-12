import { MaishiftScoreAdapter } from "maidraw-maishift-adapter/maimai";
import { getConfig } from "@/bot/core/config";
import { database } from "./database";

const apiKey = getConfig("maimai::maishift.apiKey")?.trim();
export const maishiftEnabled = !!apiKey;
export const maishift = new MaishiftScoreAdapter(database, { apiKey: apiKey ?? "" });

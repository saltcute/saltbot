import { logger } from "@saltcute/logger";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { getConfig } from "@/bot/core/config";
import { commands } from "./commands";

export const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (ready) => {
    logger.info(`Logged in as ${ready.user.tag}!`);
    if (ready.application.id !== getConfig("discord::auth.clientId")) {
        logger.error("Discord client ID does not match the logged-in application. Skipping command registration.");
        return;
    }
    try {
        await ready.application.commands.set(commands.data);
        logger.info("Successfully refreshed application commands.");
    } catch (error) {
        logger.withError(error).error("Failed to refresh application commands.");
    }
});

client.on(Events.InteractionCreate, (interaction) => {
    return commands.handleInteraction(interaction).catch((error) => logger.withError(error).error("Failed to send Discord error response."));
});

export async function login() {
    await client.login(getConfig("discord::auth.token"));
}

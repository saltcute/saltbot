import { Chuni } from "./chunithm";
import { createCommandHandler } from "./command-handler";
import { Maimai } from "./maimai";
import { Ongeki } from "./ongeki";
import * as WhenMaint from "./whenTFAreTheyGonnaMaint";

export const commands = createCommandHandler([Maimai, Chuni, Ongeki, WhenMaint]);

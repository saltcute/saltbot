## saltbot

Pretty much just a frontend adapter that connects [maiDraw](https://github.com/saltcute/maiDraw) to various messaging apps.

## Discord commands

Saltbot refreshes global slash commands once after login. Restart the bot after changing tracker tokens or installing chart data. Each game's `chart` command requires its own `assets/<game>/charts` directory under `maimai::config.localDatabasePath`.

Registration and dispatch share the same builders. If multiple instances use the same Discord application, keep their enabled commands in sync because each startup replaces the global list.

Run `npm run test:commands` to test command routing offline.

## Thanks 
- Song aliases
  - [lomotos10/GCM-bot](https://github.com/lomotos10/GCM-bot)
  - [Yuri-YuzuChaN/maimaiDX](https://github.com/Yuri-YuzuChaN/maimaiDX)

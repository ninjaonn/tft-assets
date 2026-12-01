# tft-assets

Search, view and download Teamfight Tactics assets for the current set: champions, traits, items, augments, Little Legends, arenas and booms.

All data and images come from [Community Dragon](https://communitydragon.org). Nothing is stored on the server. The build writes a search index, and the page loads every image straight from Community Dragon.

## Run locally

Requires Node.js 22 or later. There are no npm dependencies.

```sh
npm run build   # downloads the current set from Community Dragon into public/data/
npm run dev     # serves public/ on http://localhost:3000
npm test
```

## Deploy (Vercel)

1. Import the GitHub repo in Vercel. `vercel.json` sets the build command and the output folder.
2. Create a Deploy Hook in the Vercel project settings.
3. Add these environment variables to the project:
   - `DEPLOY_HOOK_URL`: the Deploy Hook URL.
   - `CRON_SECRET`: any long random string. Vercel sends it to the cron job, so nobody else can call it.

A daily cron calls `/api/rebuild`. That function compares the patch Community Dragon calls latest with the patch the site was built from, and calls the Deploy Hook only when they differ.

## Legal

tft-assets isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

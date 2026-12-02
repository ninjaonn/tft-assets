# tft-assets

Search, view and download Teamfight Tactics assets for the current set: champions, traits, items, augments, Little Legends, arenas and booms.

Data and images come from [Community Dragon](https://communitydragon.org) and Riot's [Data Dragon](https://developer.riotgames.com/docs/tft#data-dragon). Nothing is stored on the server. The build writes a search index, and the page loads every image straight from those sources.

The build picks the highest-numbered set among Community Dragon live, Data Dragon and the Community Dragon PBE, preferring them in that order on a tie. Community Dragon has the full details (stats, abilities, trait text). Data Dragon follows the TFT patch schedule, so it can carry a new set first, but it only has names, costs, augment text and images. Little Legends, arenas and booms always come from Community Dragon live.

## Run locally

Requires Node.js 22 or later. There are no npm dependencies.

```sh
npm run build   # downloads the current set into public/data/
npm run dev     # serves public/ on http://localhost:3000
npm test
```

## Deploy (Vercel)

1. Import the GitHub repo in Vercel. `vercel.json` sets the build command and the output folder.
2. Create a Deploy Hook in the Vercel project settings.
3. Add these environment variables to the project:
   - `DEPLOY_HOOK_URL`: the Deploy Hook URL.
   - `CRON_SECRET`: any long random string. Vercel sends it to the cron job, so nobody else can call it.

A daily cron calls `/api/rebuild`. That function compares the Community Dragon live patch, the PBE build and the Data Dragon version with the ones the site was built from, and calls the Deploy Hook only when one of them differs.

## Legal

tft-assets isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

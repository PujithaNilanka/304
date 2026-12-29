# 304 - Three Nought Four

Cross-platform iPhone and Android card game built with Expo, React Native, and TypeScript.

## Current prototype

The app currently supports a local practice hand against three simple computer players. It uses open trumps and a fixed 160-point contract. The four-player variant uses 24 cards (7s and 8s omitted), six cards per player, and six tricks; the remaining card values still total 304. Deck, card values/ranks, dealing, follow-suit rule, trick winner, and basic token scoring are implemented as a UI-independent rules module.

Staged bidding, closed-trump play, Caps, multiplayer rooms, and stronger AI are not implemented yet. The rules should be completed and covered by tests before adding online play.

## Run locally

Use Node.js 26.15.1 (`.nvmrc` pins the current LTS):

```sh
npm install
npm start
```

Run the core rules tests and TypeScript check with:

```sh
npm test
npm run typecheck
```

## Online architecture

There is no backend yet. When online games are added, use AWS serverless services: API Gateway HTTP APIs and Lambda for room setup, API Gateway WebSocket APIs and Lambda for live game actions, DynamoDB for room/game state, and Cognito for player identity. The server must own deals and validate every action, and send each player only their permitted view of the hand.

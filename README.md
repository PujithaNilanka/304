# 304 - Three Nought Four

Cross-platform iPhone and Android card game built with Expo, React Native, and TypeScript.

## Current prototype

The app currently supports a local practice hand against three simple computer players. Each player receives an initial three-card packet before bidding starts; bids begin at 160 and rise by 10 up to 304. Players may pass, and the highest bidder secretly selects one of their first three cards as the trump indicator before the remaining cards are dealt. In closed-trump play, players unable to follow suit play face-down; if a face-down card is trump, the trick's face-down cards and the indicator are revealed, and an unused indicator returns to the trump maker's hand. Bids of 250 or more reveal the indicator after the first trick. The trump maker cannot lead trump on the first trick when leading from the dealer's right; if their hand contains no non-trump card, trump opens automatically. The indicator can cut a non-trump trick or be played on the last trick when it is the maker's only card. If another player visibly plays a trump card, the maker must play the folded indicator, immediately opening trump. Computer players bid once when their initial hand is worth more than 60 points and choose their highest-point suit as trump. The dealer rotates one seat right after each completed hand, and the player to the dealer's right leads the first trick. At hand end, a made contract transfers one token to the bidding team; a failed contract transfers two to the defending team. The winning team gets one additional token for taking all 304 points, and transfers are limited by the losing team's token balance. The four-player variant uses 24 cards (7s and 8s omitted), six cards per player, and six tricks; the remaining card values still total 304. Deck, card values/ranks, staged dealing, bidding, follow-suit rule, closed-trump play, trick winner, and token scoring are implemented as a UI-independent rules module.

Caps, multiplayer rooms, and stronger AI are not implemented yet. The rules should be completed and covered by tests before adding online play.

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

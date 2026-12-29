# 304 - Three Nought Four

Cross-platform iPhone and Android card game built with Expo, React Native, and TypeScript.

## Current game

The game currently offers a local mode against three virtual players. Each player receives an initial three-card packet before bidding starts; bids begin at 160 and rise by 10 up to 304. The highest bidder secretly selects one of their first three cards as the trump indicator, then the remaining cards are dealt. The four-player version uses 24 cards (7s and 8s omitted), six cards per player, and six tricks; the card values total 304.

In closed-trump play, players unable to follow suit play face-down. If a face-down card is trump, the trick's folded cards and the indicator are revealed at the end of the trick; an unused indicator returns to the trump maker's hand. Bids of 250 or more reveal the indicator after the first trick. If the trump maker leads the first trick from the dealer's right, they cannot lead trump; if they have no non-trump card, trump opens automatically. The indicator can cut a non-trump trick or be played on the last trick when it is the maker's only card. If another player visibly plays a trump card, the maker may play the folded indicator to open trump immediately or choose another legal card to keep trump closed. A made contract transfers one token to the bidding team; a failed contract transfers two to the defenders. The team taking all 304 points gets one extra token, and transfers are limited by the losing team's balance.

## Online play (planned)

Remote tables are not available yet. The planned backend uses REST APIs through API Gateway and Lambda, DynamoDB for table and game state, and Cognito for player accounts. A table owner will be able to invite friends by sharing a link or table ID. The server must own the deal and validate actions, and return each player only the information they are allowed to see.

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

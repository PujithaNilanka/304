import {
  type Card,
  type PlayedCard,
  type Suit,
  TRICKS_PER_HAND,
  cardPoints,
  dealCards,
  getLegalCards,
  resolveTrick,
  scoreContract,
  shuffleDeck,
} from './rules';

export type PracticeGame = {
  hands: Card[][];
  trump: Suit;
  currentTrick: PlayedCard[];
  lastTrick: PlayedCard[] | null;
  turn: number;
  points: [number, number];
  tricks: [number, number];
  tricksByPlayer: [number, number, number, number];
  tokens: [number, number];
  result: string | null;
  matchWinner: 0 | 1 | null;
};

export function startPracticeHand(
  trump: Suit,
  tokens: [number, number],
  random: () => number = Math.random,
): PracticeGame {
  return {
    hands: dealCards(shuffleDeck(random), 3),
    trump,
    currentTrick: [],
    lastTrick: null,
    turn: 0,
    points: [0, 0],
    tricks: [0, 0],
    tricksByPlayer: [0, 0, 0, 0],
    tokens,
    result: null,
    matchWinner: null,
  };
}

export function playPracticeCard(
  game: PracticeGame,
  player: number,
  cardId: string,
): PracticeGame {
  if (game.result || player !== game.turn) return game;
  const hand = game.hands[player];
  const card = hand?.find((candidate) => candidate.id === cardId);
  if (!card) return game;

  const legal = getLegalCards(hand, game.currentTrick[0]?.card.suit);
  if (!legal.some((candidate) => candidate.id === card.id)) return game;

  const hands = game.hands.map((cards, index) =>
    index === player ? cards.filter((candidate) => candidate.id !== card.id) : cards,
  );
  const currentTrick = [...game.currentTrick, { player, card }];
  if (currentTrick.length < 4) {
    return {
      ...game,
      hands,
      currentTrick,
      turn: (player + 1) % 4,
    };
  }

  const winner = resolveTrick(currentTrick, game.trump);
  const winningTeam = winner % 2;
  const points: [number, number] = [...game.points];
  const tricks: [number, number] = [...game.tricks];
  const tricksByPlayer: [number, number, number, number] = [...game.tricksByPlayer];
  points[winningTeam] += currentTrick.reduce((total, play) => total + cardPoints(play.card), 0);
  tricks[winningTeam] += 1;
  tricksByPlayer[winner] += 1;

  let tokens = game.tokens;
  let result: string | null = null;
  let matchWinner: 0 | 1 | null = null;
  if (tricks[0] + tricks[1] === TRICKS_PER_HAND) {
    const score = scoreContract(160, points[0], 0, tokens);
    tokens = score.tokens;
    matchWinner = tokens[0] === 0 ? 1 : tokens[1] === 0 ? 0 : null;
    result = matchWinner === 0
      ? `Your team wins the game! You took ${points[0]} points.`
      : matchWinner === 1
        ? `The opponents win the game. Your team took ${points[0]} points.`
        : score.success
          ? `Contract made! Your team took ${points[0]} points.`
          : `Contract failed. Your team took ${points[0]} points.`;
  }

  return {
    ...game,
    hands,
    currentTrick: [],
    lastTrick: currentTrick,
    turn: winner,
    points,
    tricks,
    tricksByPlayer,
    tokens,
    result,
    matchWinner,
  };
}

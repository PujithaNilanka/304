export const SUITS = ['spades', 'clubs', 'diamonds', 'hearts'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['Q', 'K', '10', 'A', '9', 'J'] as const;
export type Rank = (typeof RANKS)[number];
export const PLAYER_COUNT = 4;
export const CARDS_PER_PLAYER = 6;
export const TRICKS_PER_HAND = CARDS_PER_PLAYER;
export const TOTAL_CARD_POINTS = 304;

export type Card = {
  id: string;
  suit: Suit;
  rank: Rank;
};

export type PlayedCard = {
  player: number;
  card: Card;
};

const POINTS: Record<Rank, number> = {
  Q: 2,
  K: 3,
  '10': 10,
  A: 11,
  '9': 20,
  J: 30,
};

const RANK_STRENGTH: Record<Rank, number> = {
  Q: 0,
  K: 1,
  '10': 2,
  A: 3,
  '9': 4,
  J: 5,
};

export function createDeck(): Card[] {
  return SUITS.flatMap((suit) =>
    RANKS.map((rank) => ({ id: `${rank}-${suit}`, suit, rank })),
  );
}

export function shuffleDeck(random: () => number = Math.random): Card[] {
  const deck = createDeck();
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const value = random();
    if (value < 0 || value >= 1) {
      throw new RangeError('Random source must return a value in [0, 1).');
    }
    const swapIndex = Math.floor(value * (index + 1));
    [deck[index], deck[swapIndex]] = [deck[swapIndex], deck[index]];
  }
  return deck;
}

export function dealCards(deck: Card[], dealer: number): Card[][] {
  const deckSize = PLAYER_COUNT * CARDS_PER_PLAYER;
  if (deck.length !== deckSize || new Set(deck.map((card) => card.id)).size !== deckSize) {
    throw new Error(`A 304 deal requires one complete, unique ${deckSize}-card deck.`);
  }
  if (!Number.isInteger(dealer) || dealer < 0 || dealer >= PLAYER_COUNT) {
    throw new RangeError(`Dealer must be a seat from 0 to ${PLAYER_COUNT - 1}.`);
  }

  const hands = Array.from({ length: PLAYER_COUNT }, () => [] as Card[]);
  for (let round = 0; round < CARDS_PER_PLAYER; round += 1) {
    for (let offset = 1; offset <= PLAYER_COUNT; offset += 1) {
      const player = (dealer + offset) % PLAYER_COUNT;
      hands[player].push(deck[round * PLAYER_COUNT + offset - 1]);
    }
  }
  return hands;
}

export function cardPoints(card: Card): number {
  return POINTS[card.rank];
}

export function getLegalCards(hand: Card[], leadSuit?: Suit): Card[] {
  if (!leadSuit) return hand;
  const followingSuit = hand.filter((card) => card.suit === leadSuit);
  return followingSuit.length > 0 ? followingSuit : hand;
}

function beats(candidate: Card, current: Card, leadSuit: Suit, trump: Suit): boolean {
  const candidateIsTrump = candidate.suit === trump;
  const currentIsTrump = current.suit === trump;
  if (candidateIsTrump !== currentIsTrump) return candidateIsTrump;
  if (candidate.suit !== leadSuit && !candidateIsTrump) return false;
  return RANK_STRENGTH[candidate.rank] > RANK_STRENGTH[current.rank];
}

export function resolveTrick(plays: PlayedCard[], trump: Suit): number {
  if (plays.length !== PLAYER_COUNT) {
    throw new Error(`A 304 trick must contain exactly ${PLAYER_COUNT} cards.`);
  }
  if (new Set(plays.map(({ card }) => card.id)).size !== 4) {
    throw new Error('A trick cannot contain the same card more than once.');
  }
  if (new Set(plays.map(({ player }) => player)).size !== PLAYER_COUNT
    || plays.some(({ player }) => !Number.isInteger(player) || player < 0 || player >= PLAYER_COUNT)) {
    throw new Error('A trick must contain one play from each of the four seats.');
  }
  const leadSuit = plays[0].card.suit;
  let winningPlay = plays[0];
  for (const play of plays.slice(1)) {
    if (beats(play.card, winningPlay.card, leadSuit, trump)) winningPlay = play;
  }
  return winningPlay.player;
}

export type ContractScore = {
  success: boolean;
  tokens: [number, number];
  winner: 0 | 1;
  tokenTransfer: number;
};

export function scoreContract(
  bid: number,
  declaringPoints: number,
  declaringTeam: 0 | 1,
  tokens: [number, number],
): ContractScore {
  if (!Number.isInteger(bid) || bid < 160 || bid > TOTAL_CARD_POINTS) {
    throw new RangeError(`A numeric contract must be between 160 and ${TOTAL_CARD_POINTS} points.`);
  }
  if (!Number.isInteger(declaringPoints) || declaringPoints < 0 || declaringPoints > TOTAL_CARD_POINTS) {
    throw new RangeError(`Team points must be between 0 and ${TOTAL_CARD_POINTS}.`);
  }
  if (tokens.some((count) => !Number.isInteger(count) || count < 0)) {
    throw new RangeError('Token counts must be non-negative integers.');
  }

  const success = declaringPoints >= bid;
  const nominalTransfer = success
    ? bid < 200 ? 1 : bid < 250 ? 2 : 3
    : bid < 200 ? 2 : bid < 250 ? 3 : 4;
  const winner = (success ? declaringTeam : (1 - declaringTeam)) as 0 | 1;
  const loser = (1 - winner) as 0 | 1;
  const tokenTransfer = Math.min(nominalTransfer, tokens[loser]);
  const nextTokens: [number, number] = [...tokens];
  nextTokens[winner] += tokenTransfer;
  nextTokens[loser] = Math.max(0, nextTokens[loser] - tokenTransfer);

  return { success, tokens: nextTokens, winner, tokenTransfer };
}

export const SUITS = ['spades', 'clubs', 'diamonds', 'hearts'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['Q', 'K', '10', 'A', '9', 'J'] as const;
export type Rank = (typeof RANKS)[number];
export const PLAYER_COUNT = 4;
export const CARDS_PER_PLAYER = 6;
export const INITIAL_DEAL_CARDS_PER_PLAYER = 3;
export const TRICKS_PER_HAND = CARDS_PER_PLAYER;
export const TOTAL_CARD_POINTS = 304;
export const MINIMUM_BID = 160;
export const BID_INCREMENT = 10;
export const TOKENS_PER_TEAM = 11;

export type TokenLedger = {
  won: [number, number];
  lost: [number, number];
};

export function createTokenLedger(): TokenLedger {
  return { won: [0, 0], lost: [0, 0] };
}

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

export function dealCards(
  deck: Card[],
  dealer: number,
  cardsPerPlayer = CARDS_PER_PLAYER,
): Card[][] {
  if (!Number.isInteger(cardsPerPlayer) || cardsPerPlayer < 1 || cardsPerPlayer > CARDS_PER_PLAYER) {
    throw new RangeError(`Cards per player must be between 1 and ${CARDS_PER_PLAYER}.`);
  }
  const deckSize = PLAYER_COUNT * cardsPerPlayer;
  if (deck.length !== deckSize || new Set(deck.map((card) => card.id)).size !== deckSize) {
    throw new Error(`A deal requires exactly ${deckSize} unique cards.`);
  }
  if (!Number.isInteger(dealer) || dealer < 0 || dealer >= PLAYER_COUNT) {
    throw new RangeError(`Dealer must be a seat from 0 to ${PLAYER_COUNT - 1}.`);
  }

  const hands = Array.from({ length: PLAYER_COUNT }, () => [] as Card[]);
  for (let round = 0; round < cardsPerPlayer; round += 1) {
    for (let offset = 1; offset <= PLAYER_COUNT; offset += 1) {
      const player = (dealer + offset) % PLAYER_COUNT;
      hands[player].push(deck[round * PLAYER_COUNT + offset - 1]);
    }
  }
  return hands;
}

export function nextDealer(dealer: number): number {
  if (!Number.isInteger(dealer) || dealer < 0 || dealer >= PLAYER_COUNT) {
    throw new RangeError(`Dealer must be a seat from 0 to ${PLAYER_COUNT - 1}.`);
  }
  return (dealer + 1) % PLAYER_COUNT;
}

export function cardPoints(card: Card): number {
  return POINTS[card.rank];
}

export function sortCardsBySuitAndPoints(cards: Card[]): Card[] {
  return [...cards].sort((first, second) =>
    SUITS.indexOf(first.suit) - SUITS.indexOf(second.suit)
      || cardPoints(second) - cardPoints(first),
  );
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
  tokens: TokenLedger;
  winner: 0 | 1;
  tokenTransfer: number;
};

export function scoreContract(
  bid: number,
  declaringPoints: number,
  declaringTeam: 0 | 1,
  tokens: TokenLedger,
): ContractScore {
  if (!Number.isInteger(bid) || bid < 160 || bid > TOTAL_CARD_POINTS) {
    throw new RangeError(`A numeric contract must be between 160 and ${TOTAL_CARD_POINTS} points.`);
  }
  if (!Number.isInteger(declaringPoints) || declaringPoints < 0 || declaringPoints > TOTAL_CARD_POINTS) {
    throw new RangeError(`Team points must be between 0 and ${TOTAL_CARD_POINTS}.`);
  }
  const tokenCounts = [...tokens.won, ...tokens.lost];
  if (tokenCounts.some((count) =>
    !Number.isInteger(count) || count < 0 || count > TOKENS_PER_TEAM)) {
    throw new RangeError(`Token counts must be integers between 0 and ${TOKENS_PER_TEAM}.`);
  }

  const success = declaringPoints >= bid;
  const winner = (success ? declaringTeam : (1 - declaringTeam)) as 0 | 1;
  const loser = (1 - winner) as 0 | 1;
  const winningPoints = success
    ? declaringPoints
    : TOTAL_CARD_POINTS - declaringPoints;
  const nominalTransfer = (success ? 1 : 2)
    + (winningPoints === TOTAL_CARD_POINTS ? 1 : 0);
  const tokenTransfer = Math.min(nominalTransfer, TOKENS_PER_TEAM - tokens.lost[loser]);
  const nextTokens: TokenLedger = {
    won: [tokens.won[0], tokens.won[1]],
    lost: [tokens.lost[0], tokens.lost[1]],
  };
  nextTokens.won[winner] += tokenTransfer;
  nextTokens.lost[loser] += tokenTransfer;

  return { success, tokens: nextTokens, winner, tokenTransfer };
}

export function nextBid(currentBid: number | null): number | null {
  if (currentBid === null) return MINIMUM_BID;
  if (currentBid >= TOTAL_CARD_POINTS) return null;
  return Math.min(currentBid + BID_INCREMENT, TOTAL_CARD_POINTS);
}

export function previousBid(currentBid: number): number {
  if (currentBid <= MINIMUM_BID) return MINIMUM_BID;
  if (currentBid >= TOTAL_CARD_POINTS) {
    return MINIMUM_BID
      + Math.floor((TOTAL_CARD_POINTS - MINIMUM_BID) / BID_INCREMENT) * BID_INCREMENT;
  }
  return Math.max(MINIMUM_BID, currentBid - BID_INCREMENT);
}

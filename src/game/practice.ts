import {
  type Card,
  type PlayedCard,
  type Suit,
  type TokenLedger,
  BID_INCREMENT,
  CARDS_PER_PLAYER,
  INITIAL_DEAL_CARDS_PER_PLAYER,
  MINIMUM_BID,
  PLAYER_COUNT,
  SUITS,
  TOTAL_CARD_POINTS,
  TOKENS_PER_TEAM,
  TRICKS_PER_HAND,
  cardPoints,
  dealCards,
  getLegalCards,
  nextDealer,
  nextBid,
  resolveTrick,
  scoreContract,
  shuffleDeck,
} from './rules';

export const PRACTICE_DEALER = PLAYER_COUNT - 1;
export const OPENING_BID_POINT_THRESHOLD = 9;

export type PracticeResult = {
  title: string;
  points: string;
  tokens: string;
};

export type PracticePlay = PlayedCard & {
  faceDown: boolean;
  revealed: boolean;
  isTrumpIndicator: boolean;
};

export type TrumpOpenEvent = {
  indicator: Card;
  cuts: { player: number; card: Card }[];
};

export type PracticeGame = {
  hands: Card[][];
  undealtCards: Card[];
  dealer: number;
  phase: 'bidding' | 'choose-trump' | 'playing';
  currentBid: number | null;
  winningBidder: number | null;
  activeBidders: boolean[];
  hasBid: boolean[];
  notice: string | null;
  trump: Suit | null;
  trumpMaker: number | null;
  trumpIndicator: Card | null;
  trumpRevealed: boolean;
  trumpOpenEvent: TrumpOpenEvent | null;
  indicatorPlayed: boolean;
  currentTrick: PracticePlay[];
  lastTrick: PracticePlay[] | null;
  turn: number;
  points: [number, number];
  tricks: [number, number];
  tricksByPlayer: [number, number, number, number];
  tokens: TokenLedger;
  result: PracticeResult | null;
  roundWinner: 0 | 1 | null;
  matchWinner: 0 | 1 | null;
};

export function startPracticeHand(
  tokens: TokenLedger,
  random: () => number = Math.random,
  dealer = PRACTICE_DEALER,
): PracticeGame {
  const deck = shuffleDeck(random);
  const firstDealSize = PLAYER_COUNT * INITIAL_DEAL_CARDS_PER_PLAYER;
  return {
    hands: dealCards(
      deck.slice(0, firstDealSize),
      dealer,
      INITIAL_DEAL_CARDS_PER_PLAYER,
    ),
    undealtCards: deck.slice(firstDealSize),
    dealer,
    phase: 'bidding',
    currentBid: null,
    winningBidder: null,
    activeBidders: Array.from({ length: PLAYER_COUNT }, () => true),
    hasBid: Array.from({ length: PLAYER_COUNT }, () => false),
    notice: null,
    trump: null,
    trumpMaker: null,
    trumpIndicator: null,
    trumpRevealed: false,
    trumpOpenEvent: null,
    indicatorPlayed: false,
    currentTrick: [],
    lastTrick: null,
    turn: nextDealer(dealer),
    points: [0, 0],
    tricks: [0, 0],
    tricksByPlayer: [0, 0, 0, 0],
    tokens: {
      won: [...tokens.won],
      lost: [...tokens.lost],
    },
    result: null,
    roundWinner: null,
    matchWinner: null,
  };
}

export function mustOpenAtMinimum(game: PracticeGame, player: number): boolean {
  if (game.phase !== 'bidding' || game.currentBid !== null) return false;
  const team = player % 2;
  return game.hands.some((hand, seat) =>
    seat % 2 === team
    && hand.reduce((total, card) => total + cardPoints(card), 0) > OPENING_BID_POINT_THRESHOLD,
  );
}

function nextActiveBidder(activeBidders: boolean[], after: number): number {
  for (let offset = 1; offset <= PLAYER_COUNT; offset += 1) {
    const player = (after + offset) % PLAYER_COUNT;
    if (activeBidders[player]) return player;
  }
  throw new Error('No active bidders remain.');
}

function advanceAuction(
  game: PracticeGame,
  player: number,
  random: () => number,
): PracticeGame {
  if (game.currentBid === null) {
    if (game.activeBidders.every((active) => !active)) {
      return {
        ...startPracticeHand(game.tokens, random, game.dealer),
        notice: 'Everyone passed. A new deal is ready.',
      };
    }
  } else if (game.winningBidder !== null) {
    const anotherBidderIsActive = game.activeBidders.some(
      (active, seat) => active && seat !== game.winningBidder,
    );
    if (!anotherBidderIsActive) {
      return {
        ...game,
        phase: 'choose-trump',
        turn: game.winningBidder,
      };
    }
  }

  return {
    ...game,
    turn: nextActiveBidder(game.activeBidders, player),
  };
}

export function bidPractice(
  game: PracticeGame,
  player: number,
  bid: number,
  random: () => number = Math.random,
): PracticeGame {
  const openingBidIsMandatory = mustOpenAtMinimum(game, player);
  const legalBid = game.currentBid === null
    ? openingBidIsMandatory
      ? bid === MINIMUM_BID ? MINIMUM_BID : null
      : isValidOpeningBid(bid) ? bid : null
    : nextBid(game.currentBid);
  if (
    game.phase !== 'bidding'
    || player !== game.turn
    || !game.activeBidders[player]
    || legalBid === null
    || bid !== legalBid
  ) {
    return game;
  }

  const hasBid = [...game.hasBid];
  hasBid[player] = true;
  return advanceAuction(
    {
      ...game,
      hasBid,
      currentBid: bid,
      winningBidder: player,
      notice: null,
    },
    player,
    random,
  );
}

function isValidOpeningBid(bid: number): boolean {
  return Number.isInteger(bid)
    && bid >= MINIMUM_BID
    && bid <= TOTAL_CARD_POINTS
    && (bid === TOTAL_CARD_POINTS || (bid - MINIMUM_BID) % BID_INCREMENT === 0);
}

export function passPracticeBid(
  game: PracticeGame,
  player: number,
  random: () => number = Math.random,
): PracticeGame {
  if (
    game.phase !== 'bidding'
    || player !== game.turn
    || !game.activeBidders[player]
    || mustOpenAtMinimum(game, player)
  ) {
    return game;
  }

  const activeBidders = [...game.activeBidders];
  activeBidders[player] = false;
  return advanceAuction(
    {
      ...game,
      activeBidders,
      notice: null,
    },
    player,
    random,
  );
}

export function choosePracticeTrump(
  game: PracticeGame,
  player: number,
  indicatorCardId: string,
): PracticeGame {
  if (
    game.phase !== 'choose-trump'
    || player !== game.winningBidder
    || !Number.isInteger(player)
    || player < 0
    || player >= PLAYER_COUNT
  ) {
    return game;
  }

  const indicator = game.hands[player].find((card) => card.id === indicatorCardId);
  if (!indicator) return game;

  const remainingCardsPerPlayer = CARDS_PER_PLAYER - INITIAL_DEAL_CARDS_PER_PLAYER;
  const secondDeal = dealCards(
    game.undealtCards,
    game.dealer,
    remainingCardsPerPlayer,
  );
  const hands = game.hands.map((hand, seat) => [
    ...hand.filter((card) => card.id !== indicator.id),
    ...secondDeal[seat],
  ]);
  const opensForFirstLead = nextDealer(game.dealer) === player
    && hands[player].every((card) => card.suit === indicator.suit);
  if (opensForFirstLead) hands[player].push(indicator);

  return {
    ...game,
    hands,
    undealtCards: [],
    phase: 'playing',
    trump: indicator.suit,
    trumpMaker: player,
    trumpIndicator: indicator,
    trumpRevealed: opensForFirstLead,
    trumpOpenEvent: opensForFirstLead ? { indicator, cuts: [] } : null,
    indicatorPlayed: false,
    turn: nextDealer(game.dealer),
    notice: null,
  };
}

function anotherPlayerPlayedVisibleTrump(game: PracticeGame, player: number): boolean {
  return game.trump !== null && game.currentTrick.some(
    (play) => play.player !== player
      && play.card.suit === game.trump
      && (!play.faceDown || play.revealed),
  );
}

export function getLegalPracticeCards(game: PracticeGame, player: number): Card[] {
  if (game.phase !== 'playing' || !Number.isInteger(player) || player < 0 || player >= PLAYER_COUNT) {
    return [];
  }

  const hand = game.hands[player];
  const leadSuit = game.currentTrick[0]?.card.suit;
  const hasLeadSuit = leadSuit !== undefined && hand.some((card) => card.suit === leadSuit);
  let legal = getLegalCards(hand, leadSuit);

  const isTrumpMakerFirstLead = !game.trumpRevealed
    && game.tricks[0] + game.tricks[1] === 0
    && game.currentTrick.length === 0
    && player === game.trumpMaker
    && player === nextDealer(game.dealer);
  if (isTrumpMakerFirstLead && game.trump !== null) {
    legal = legal.filter((card) => card.suit !== game.trump);
  }

  const indicatorIsReserved = player === game.trumpMaker
    && game.trumpIndicator !== null
    && !game.trumpRevealed
    && !game.indicatorPlayed;
  if (indicatorIsReserved && game.trumpIndicator) {
    if (anotherPlayerPlayedVisibleTrump(game, player)) {
      legal = [...legal, game.trumpIndicator];
    }

    const canCut = leadSuit !== undefined
      && leadSuit !== game.trump
      && !hasLeadSuit;
    const isFinalCard = game.tricks[0] + game.tricks[1] === TRICKS_PER_HAND - 1
      && hand.length === 0;
    if (canCut || isFinalCard) legal = [...legal, game.trumpIndicator];

    if (canCut) {
      legal = legal.filter((card) => card.suit !== game.trump);
      if (!legal.some((card) => card.id === game.trumpIndicator?.id)) {
        legal.push(game.trumpIndicator);
      }
    }
  }

  return legal;
}

export function canPeekAtFoldedCards(game: PracticeGame, player: number): boolean {
  if (
    game.phase !== 'playing'
    || game.trumpMaker !== player
    || !Number.isInteger(player)
    || player < 0
    || player >= PLAYER_COUNT
  ) {
    return false;
  }

  const leadSuit = game.currentTrick[0]?.card.suit;
  const isVoidBeforeResponding = leadSuit !== undefined
    && !game.hands[player].some((card) => card.suit === leadSuit)
    && !game.currentTrick.some((play) => play.player === player);
  return !isVoidBeforeResponding;
}

function highestPointSuit(hand: Card[]): Suit {
  const pointsBySuit = new Map<Suit, number>(
    SUITS.map((suit) => [
      suit,
      hand
        .filter((card) => card.suit === suit)
        .reduce((total, card) => total + cardPoints(card), 0),
    ]),
  );
  return SUITS.reduce((best, suit) =>
    (pointsBySuit.get(suit) ?? 0) > (pointsBySuit.get(best) ?? 0) ? suit : best,
  );
}

export function takeComputerTurn(
  game: PracticeGame,
  random: () => number = Math.random,
): PracticeGame {
  if (game.phase === 'bidding' && game.turn !== 0) {
    const player = game.turn;
    if (mustOpenAtMinimum(game, player)) {
      return bidPractice(game, player, MINIMUM_BID, random);
    }
    const pointsInHand = game.hands[player].reduce(
      (total, card) => total + cardPoints(card),
      0,
    );
    const bid = nextBid(game.currentBid);
    if (pointsInHand > 60 && !game.hasBid[player] && bid !== null) {
      return bidPractice(game, player, bid, random);
    }
    return passPracticeBid(game, player, random);
  }

  if (game.phase === 'choose-trump' && game.turn !== 0) {
    const suit = highestPointSuit(game.hands[game.turn]);
    const indicator = game.hands[game.turn]
      .filter((card) => card.suit === suit)
      .reduce<Card | null>(
        (lowest, card) => !lowest || cardPoints(card) < cardPoints(lowest) ? card : lowest,
        null,
      );
    if (!indicator) throw new Error('The trump maker must hold a card of the chosen trump suit.');
    return choosePracticeTrump(game, game.turn, indicator.id);
  }

  return game;
}

export function playPracticeCard(
  game: PracticeGame,
  player: number,
  cardId: string,
): PracticeGame {
  if (
    game.phase !== 'playing'
    || game.result
    || game.trump === null
    || game.currentBid === null
    || game.winningBidder === null
    || player !== game.turn
  ) {
    return game;
  }
  const hand = game.hands[player];
  const legal = getLegalPracticeCards(game, player);
  const isTrumpIndicator = player === game.trumpMaker
    && !game.trumpRevealed
    && !game.indicatorPlayed
    && game.trumpIndicator?.id === cardId;
  const card = isTrumpIndicator
    ? game.trumpIndicator
    : hand?.find((candidate) => candidate.id === cardId);
  if (!card || !legal.some((candidate) => candidate.id === card.id)) return game;

  const hands = game.hands.map((cards, index) =>
    index === player && !isTrumpIndicator
      ? cards.filter((candidate) => candidate.id !== card.id)
      : cards,
  );
  const leadSuit = game.currentTrick[0]?.card.suit;
  const cannotFollow = leadSuit !== undefined
    && !hand.some((candidate) => candidate.suit === leadSuit);
  const opensTrumpWithIndicator = isTrumpIndicator
    && anotherPlayerPlayedVisibleTrump(game, player);
  const currentTrick = [
    ...game.currentTrick.map((play) =>
      opensTrumpWithIndicator && play.faceDown ? { ...play, revealed: true } : play,
    ),
    {
      player,
      card,
      faceDown: !game.trumpRevealed && (isTrumpIndicator || cannotFollow),
      revealed: opensTrumpWithIndicator,
      isTrumpIndicator,
    },
  ];
  if (currentTrick.length < PLAYER_COUNT) {
    return {
      ...game,
      hands,
      currentTrick,
      trumpRevealed: game.trumpRevealed || opensTrumpWithIndicator,
      trumpOpenEvent: opensTrumpWithIndicator && game.trumpIndicator
        ? {
          indicator: game.trumpIndicator,
          cuts: currentTrick
            .filter((play) => play.faceDown && play.card.suit === game.trump)
            .map(({ player: cutPlayer, card: cutCard }) => ({ player: cutPlayer, card: cutCard })),
        }
        : game.trumpOpenEvent,
      indicatorPlayed: game.indicatorPlayed || isTrumpIndicator,
      turn: (player + 1) % PLAYER_COUNT,
    };
  }

  const winner = resolveTrick(currentTrick, game.trump);
  const tricksPlayed = game.tricks[0] + game.tricks[1] + 1;
  const foundHiddenTrump = !game.trumpRevealed
    && currentTrick.some((play) => play.faceDown && play.card.suit === game.trump);
  const revealsAfterFirstTrick = !game.trumpRevealed
    && game.currentBid >= 250
    && tricksPlayed === 1;
  const trumpRevealed = game.trumpRevealed || foundHiddenTrump || revealsAfterFirstTrick;
  const trumpOpenEvent = !game.trumpRevealed && trumpRevealed && game.trumpIndicator
    ? {
      indicator: game.trumpIndicator,
      cuts: foundHiddenTrump
        ? currentTrick
          .filter((play) => play.faceDown && play.card.suit === game.trump)
          .map(({ player: cutPlayer, card: cutCard }) => ({ player: cutPlayer, card: cutCard }))
        : [],
    }
    : game.trumpOpenEvent;
  const lastTrick = foundHiddenTrump
    ? currentTrick.map((play) => play.faceDown ? { ...play, revealed: true } : play)
    : currentTrick;
  const indicatorPlayed = game.indicatorPlayed || isTrumpIndicator;
  let resolvedHands = hands;
  const indicatorToReturn = game.trumpIndicator;
  if (
    trumpRevealed
    && !game.trumpRevealed
    && !indicatorPlayed
    && game.trumpMaker !== null
    && indicatorToReturn
  ) {
    resolvedHands = hands.map((cards, seat) =>
      seat === game.trumpMaker ? [...cards, indicatorToReturn] : cards,
    );
  }
  const winningTeam = winner % 2;
  const declaringTeam = (game.winningBidder % 2) as 0 | 1;
  const points: [number, number] = [...game.points];
  const tricks: [number, number] = [...game.tricks];
  const tricksByPlayer: [number, number, number, number] = [...game.tricksByPlayer];
  points[winningTeam] += currentTrick.reduce((total, play) => total + cardPoints(play.card), 0);
  tricks[winningTeam] += 1;
  tricksByPlayer[winner] += 1;

  let tokens = game.tokens;
  let result: PracticeResult | null = null;
  let roundWinner: 0 | 1 | null = null;
  let matchWinner: 0 | 1 | null = null;
  if (tricks[0] + tricks[1] === TRICKS_PER_HAND) {
    const score = scoreContract(
      game.currentBid,
      points[declaringTeam],
      declaringTeam,
      tokens,
    );
    tokens = score.tokens;
    roundWinner = score.winner;
    matchWinner = tokens.lost[0] === TOKENS_PER_TEAM
      ? 1
      : tokens.lost[1] === TOKENS_PER_TEAM ? 0 : null;
    const declaringTeamName = declaringTeam === 0 ? 'Your team' : 'The opponents';
    const winningTeamName = score.winner === 0 ? 'Your team' : 'The opponents';
    const tokenResult = `${winningTeamName} gained ${score.tokenTransfer} token${score.tokenTransfer === 1 ? '' : 's'}.`;
    result = {
      title: matchWinner === 0
        ? 'Congratulations! Your team wins!'
        : matchWinner === 1
          ? 'Congratulations! The opponents win!'
          : score.success
            ? 'Contract made!'
            : 'Contract failed.',
      points: matchWinner === null
        ? `${declaringTeamName} took ${points[declaringTeam]} points.`
        : `Your team took ${points[0]} points.`,
      tokens: tokenResult,
    };
  }

  return {
    ...game,
    hands: resolvedHands,
    currentTrick: [],
    lastTrick,
    trumpRevealed,
    trumpOpenEvent,
    indicatorPlayed,
    turn: winner,
    points,
    tricks,
    tricksByPlayer,
    tokens,
    result,
    roundWinner,
    matchWinner,
  };
}

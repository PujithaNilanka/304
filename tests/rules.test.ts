import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  type Card,
  CARDS_PER_PLAYER,
  cardPoints,
  createTokenLedger,
  createDeck,
  dealCards,
  INITIAL_DEAL_CARDS_PER_PLAYER,
  getLegalCards,
  nextBid,
  nextDealer,
  previousBid,
  PLAYER_COUNT,
  resolveTrick,
  scoreContract,
  shuffleDeck,
  sortCardsBySuitAndPoints,
  TOTAL_CARD_POINTS,
} from '../src/game/rules';
import {
  type PracticeGame,
  bidPractice,
  canPeekAtFoldedCards,
  choosePracticeTrump,
  getLegalPracticeCards,
  mustOpenAtMinimum,
  passPracticeBid,
  playPracticeCard,
  startPracticeHand,
  takeComputerTurn,
} from '../src/game/practice';

const card = (rank: Card['rank'], suit: Card['suit']): Card => ({
  id: `${rank}-${suit}`,
  rank,
  suit,
});

function makeNonQualifyingOpeningGame(game: PracticeGame): PracticeGame {
  const cards = [...game.hands.flat(), ...game.undealtCards];
  const queens = cards.filter(({ rank }) => rank === 'Q').slice(0, 3);
  const kings = cards.filter(({ rank }) => rank === 'K').slice(0, 3);
  const reservedIds = new Set([...queens, ...kings].map(({ id }) => id));
  const remaining = cards.filter(({ id }) => !reservedIds.has(id));
  return {
    ...game,
    hands: [queens, remaining.slice(0, 3), kings, remaining.slice(3, 6)],
    undealtCards: remaining.slice(6),
  };
}

function makeClosedTrumpGame(bid = 160): PracticeGame {
  let game = makeNonQualifyingOpeningGame(startPracticeHand(createTokenLedger(), () => 0.5));
  game = bidPractice(game, 0, bid);
  game = passPracticeBid(game, 1);
  game = passPracticeBid(game, 2);
  game = passPracticeBid(game, 3);
  const indicator = game.hands[0][0];
  game = choosePracticeTrump(game, 0, indicator.id);
  return {
    ...game,
    hands: game.hands.map((hand, seat) =>
      seat === 0 ? hand.filter((item) => item.id !== indicator.id) : hand,
    ),
    trumpIndicator: indicator,
    trumpRevealed: false,
    trumpOpenEvent: null,
    indicatorPlayed: false,
  };
}

const practicePlay = (
  player: number,
  rank: Card['rank'],
  suit: Card['suit'],
  faceDown = false,
) => ({
  player,
  card: card(rank, suit),
  faceDown,
  revealed: false,
  isTrumpIndicator: false,
});

describe('304 card rules', () => {
  it('creates a 24-card deck without sevens or eights and worth 304 points', () => {
    const deck = createDeck();
    assert.equal(deck.length, 24);
    assert.equal(new Set(deck.map(({ id }) => id)).size, 24);
    assert.deepEqual([...new Set(deck.map(({ rank }) => rank))], ['Q', 'K', '10', 'A', '9', 'J']);
    assert.equal(deck.reduce((sum, item) => sum + cardPoints(item), 0), TOTAL_CARD_POINTS);
  });

  it('deals six cards per seat beginning to the dealer’s right', () => {
    const deck = createDeck();
    const hands = dealCards(deck, 3);
    assert.deepEqual(hands.map((hand) => hand.length), [6, 6, 6, 6]);
    assert.deepEqual(hands[0].slice(0, 2), [deck[0], deck[4]]);
    assert.equal(new Set(hands.flat().map(({ id }) => id)).size, 24);
  });

  it('deals an initial packet and the remaining cards in the same order', () => {
    const deck = createDeck();
    const initialDealSize = PLAYER_COUNT * INITIAL_DEAL_CARDS_PER_PLAYER;
    const firstDeal = dealCards(
      deck.slice(0, initialDealSize),
      3,
      INITIAL_DEAL_CARDS_PER_PLAYER,
    );
    const secondDeal = dealCards(
      deck.slice(initialDealSize),
      3,
      CARDS_PER_PLAYER - INITIAL_DEAL_CARDS_PER_PLAYER,
    );
    const completeDeal = dealCards(deck, 3);

    assert.deepEqual(firstDeal.map((hand) => hand.length), [3, 3, 3, 3]);
    assert.deepEqual(
      firstDeal.map((hand, player) => [...hand, ...secondDeal[player]]),
      completeDeal,
    );
  });

  it('offers the opening bid and raises in ten-point steps up to the point total', () => {
    assert.equal(nextBid(null), 160);
    assert.equal(nextBid(160), 170);
    assert.equal(nextBid(300), TOTAL_CARD_POINTS);
    assert.equal(nextBid(TOTAL_CARD_POINTS), null);
    assert.equal(previousBid(160), 160);
    assert.equal(previousBid(170), 160);
    assert.equal(previousBid(TOTAL_CARD_POINTS), 300);
  });

  it('lets the opening bidder choose a higher bid while later bids raise by one step', () => {
    const game = makeNonQualifyingOpeningGame(startPracticeHand(createTokenLedger(), () => 0.5));
    const openingBid = bidPractice(game, 0, 190);
    assert.equal(openingBid.currentBid, 190);
    assert.equal(bidPractice(game, 0, 195), game);
    assert.equal(bidPractice(game, 0, TOTAL_CARD_POINTS).currentBid, TOTAL_CARD_POINTS);

    assert.equal(bidPractice(openingBid, 1, 210), openingBid);
    assert.equal(bidPractice(openingBid, 1, 200).currentBid, 200);
  });

  it('shuffles deterministically when given a random source', () => {
    const first = shuffleDeck(() => 0.5);
    const second = shuffleDeck(() => 0.5);
    assert.deepEqual(first, second);
    assert.notDeepEqual(first, createDeck());
  });

  it('requires following suit when possible', () => {
    const hand = [card('J', 'hearts'), card('Q', 'clubs'), card('A', 'clubs')];
    assert.deepEqual(getLegalCards(hand, 'clubs'), [hand[1], hand[2]]);
    assert.deepEqual(getLegalCards([hand[0]], 'clubs'), [hand[0]]);
  });

  it('sorts the displayed hand by suit and descending card points without mutating it', () => {
    const hand = [
      card('Q', 'hearts'),
      card('A', 'spades'),
      card('J', 'spades'),
      card('Q', 'spades'),
      card('J', 'clubs'),
      card('9', 'spades'),
      card('10', 'diamonds'),
    ];
    const originalIds = hand.map(({ id }) => id);

    assert.deepEqual(
      sortCardsBySuitAndPoints(hand).map(({ id }) => id),
      ['J-spades', '9-spades', 'A-spades', 'Q-spades', 'J-clubs', '10-diamonds', 'Q-hearts'],
    );
    assert.deepEqual(hand.map(({ id }) => id), originalIds);
  });

  it('uses J-9-A-10-K-Q order and lets trump beat the led suit', () => {
    const plays = [
      { player: 0, card: card('A', 'hearts') },
      { player: 1, card: card('9', 'hearts') },
      { player: 2, card: card('Q', 'spades') },
      { player: 3, card: card('J', 'spades') },
    ];
    assert.equal(resolveTrick(plays, 'spades'), 3);
    assert.equal(resolveTrick(plays.slice(0, 2).concat([
      { player: 2, card: card('Q', 'clubs') },
      { player: 3, card: card('J', 'diamonds') },
    ]), 'spades'), 1);
  });

  it('ignores off-suit non-trumps when resolving a trick', () => {
    const plays = [
      { player: 0, card: card('K', 'clubs') },
      { player: 1, card: card('J', 'diamonds') },
      { player: 2, card: card('9', 'clubs') },
      { player: 3, card: card('A', 'hearts') },
    ];
    assert.equal(resolveTrick(plays, 'spades'), 2);
  });

  it('does not let a high off-suit card beat the led suit', () => {
    const plays = [
      { player: 0, card: card('Q', 'clubs') },
      { player: 1, card: card('Q', 'diamonds') },
      { player: 2, card: card('J', 'diamonds') },
      { player: 3, card: card('Q', 'hearts') },
    ];
    assert.equal(resolveTrick(plays, 'spades'), 0);
  });

  it('awards one token when the bidding team makes its contract', () => {
    assert.deepEqual(scoreContract(190, 190, 0, createTokenLedger()), {
      success: true,
      tokens: { won: [1, 0], lost: [0, 1] },
      winner: 0,
      tokenTransfer: 1,
    });
  });

  it('awards two tokens to defenders when the bidding team fails', () => {
    assert.deepEqual(scoreContract(220, 219, 1, createTokenLedger()), {
      success: false,
      tokens: { won: [2, 0], lost: [0, 2] },
      winner: 0,
      tokenTransfer: 2,
    });
  });

  it('awards one extra token when the winning team takes all 304 points', () => {
    assert.deepEqual(scoreContract(160, TOTAL_CARD_POINTS, 0, createTokenLedger()), {
      success: true,
      tokens: { won: [2, 0], lost: [0, 2] },
      winner: 0,
      tokenTransfer: 2,
    });
    assert.deepEqual(scoreContract(160, 0, 0, createTokenLedger()), {
      success: false,
      tokens: { won: [0, 3], lost: [3, 0] },
      winner: 1,
      tokenTransfer: 3,
    });
  });

  it('limits token transfers to the losing team’s remaining own-color tokens', () => {
    const tokens = createTokenLedger();
    tokens.won = [10, 10];
    tokens.lost = [10, 10];

    assert.deepEqual(scoreContract(160, 0, 0, tokens), {
      success: false,
      tokens: { won: [10, 11], lost: [11, 10] },
      winner: 1,
      tokenTransfer: 1,
    });
  });

  it('deals three cards before bidding and the rest after the winner chooses trump', () => {
    const initialGame = startPracticeHand(createTokenLedger(), () => 0.5);
    assert.equal(initialGame.phase, 'bidding');
    assert.equal(initialGame.turn, 0);
    assert.deepEqual(initialGame.hands.map((hand) => hand.length), [3, 3, 3, 3]);
    assert.equal(initialGame.undealtCards.length, 12);
    assert.equal(initialGame.trump, null);

    let auction = bidPractice(initialGame, 0, 160);
    assert.equal(auction.currentBid, 160);
    assert.equal(auction.winningBidder, 0);
    assert.equal(auction.turn, 1);
    assert.equal(bidPractice(auction, 1, 180), auction);

    auction = passPracticeBid(auction, 1);
    auction = passPracticeBid(auction, 2);
    auction = passPracticeBid(auction, 3);
    assert.equal(auction.phase, 'choose-trump');
    assert.equal(auction.turn, 0);
    assert.deepEqual(auction.hands.map((hand) => hand.length), [3, 3, 3, 3]);

    const indicator = auction.hands[0][0];
    const playingGame = choosePracticeTrump(auction, 0, indicator.id);
    assert.equal(playingGame.phase, 'playing');
    assert.equal(playingGame.trump, indicator.suit);
    assert.equal(playingGame.trumpIndicator?.id, indicator.id);
    assert.equal(playingGame.turn, 0);
    assert.equal(playingGame.hands[0].length, playingGame.trumpRevealed ? 6 : 5);
    assert.deepEqual(playingGame.hands.slice(1).map((hand) => hand.length), [6, 6, 6]);
    assert.equal(
      playingGame.hands[0].some((item) => item.id === indicator.id),
      playingGame.trumpRevealed,
    );
    assert.equal(playingGame.undealtCards.length, 0);
  });

  it('keeps the selected indicator hidden and removes it from the maker’s hand', () => {
    const game = makeClosedTrumpGame();
    assert.equal(game.trumpRevealed, false);
    assert.equal(game.trumpMaker, 0);
    assert.equal(game.trump, game.trumpIndicator?.suit);
    assert.equal(game.hands[0].some((item) => item.id === game.trumpIndicator?.id), false);
    assert.equal(game.hands[0].length + 1, 6);
  });

  it('lets the trump maker pass or open with the folded indicator on an exposed trump card', () => {
    const game = makeClosedTrumpGame();
    const indicator = card('Q', 'spades');
    const hands = game.hands.map((hand) => [...hand]);
    hands[0] = [card('A', 'hearts'), card('K', 'clubs')];
    const state: PracticeGame = {
      ...game,
      hands,
      trump: 'spades',
      trumpIndicator: indicator,
      turn: 0,
      currentTrick: [practicePlay(1, 'J', 'spades')],
    };

    const legalCards = getLegalPracticeCards(state, 0);
    assert.ok(legalCards.some(({ id }) => id === indicator.id));
    assert.ok(legalCards.some(({ id }) => id === 'A-hearts'));

    const passed = playPracticeCard(state, 0, 'A-hearts');
    assert.equal(passed.trumpRevealed, false);
    assert.equal(passed.currentTrick[1].card.id, 'A-hearts');

    const opened = playPracticeCard(state, 0, indicator.id);
    assert.equal(opened.trumpRevealed, true);
    assert.equal(opened.currentTrick[1].revealed, true);
    assert.deepEqual(opened.trumpOpenEvent, {
      indicator,
      cuts: [{ player: 0, card: indicator }],
    });
  });

  it('forces a void player’s card face-down and keeps it hidden if it is not trump', () => {
    const game = makeClosedTrumpGame();
    const hands = game.hands.map((hand) => [...hand]);
    hands[3] = [card('K', 'clubs')];
    const state: PracticeGame = {
      ...game,
      hands,
      trump: 'spades',
      turn: 3,
      currentTrick: [
        practicePlay(0, 'A', 'hearts'),
        practicePlay(1, 'K', 'hearts'),
        practicePlay(2, 'Q', 'hearts'),
      ],
    };

    const afterTrick = playPracticeCard(state, 3, hands[3][0].id);
    assert.equal(afterTrick.trumpRevealed, false);
    assert.equal(afterTrick.lastTrick?.[3].faceDown, true);
    assert.equal(afterTrick.lastTrick?.[3].revealed, false);
    assert.equal(afterTrick.hands[0].some((item) => item.id === game.trumpIndicator?.id), false);
  });

  it('blocks the void trump maker from peeking until they cut or pass', () => {
    const game = makeClosedTrumpGame();
    const hands = game.hands.map((hand) => [...hand]);
    hands[0] = [card('K', 'clubs')];
    const state: PracticeGame = {
      ...game,
      hands,
      phase: 'playing',
      turn: 0,
      currentTrick: [
        practicePlay(1, 'A', 'hearts'),
        practicePlay(2, '9', 'clubs', true),
      ],
    };

    assert.equal(canPeekAtFoldedCards(state, 0), false);
    assert.equal(canPeekAtFoldedCards({
      ...state,
      turn: 1,
      currentTrick: [...state.currentTrick, practicePlay(0, 'K', 'clubs', true)],
    }, 0), true);
    assert.equal(canPeekAtFoldedCards({
      ...state,
      hands: [[card('Q', 'hearts')], ...state.hands.slice(1)],
    }, 0), true);
  });

  it('reveals every face-down card when a hidden trump appears and returns an unused indicator', () => {
    const game = makeClosedTrumpGame();
    const indicator = card('Q', 'spades');
    const hands = game.hands.map((hand) => [...hand]);
    hands[0] = [card('A', 'clubs'), card('K', 'spades')];
    const state: PracticeGame = {
      ...game,
      hands,
      trump: 'spades',
      trumpIndicator: indicator,
      turn: 0,
      currentTrick: [
        practicePlay(1, 'A', 'hearts'),
        practicePlay(2, '9', 'spades', true),
        practicePlay(3, 'K', 'clubs', true),
      ],
    };

    const legal = getLegalPracticeCards(state, 0);
    assert.deepEqual(legal.map((item) => item.id), ['A-clubs', indicator.id]);
    assert.equal(playPracticeCard(state, 0, 'K-spades'), state);

    const afterTrick = playPracticeCard(state, 0, indicator.id);
    assert.equal(afterTrick.trumpRevealed, true);
    assert.equal(afterTrick.indicatorPlayed, true);
    assert.equal(afterTrick.turn, 2);
    assert.ok(afterTrick.lastTrick?.filter((play) => play.faceDown).every((play) => play.revealed));
    assert.equal(afterTrick.hands[0].some((item) => item.id === indicator.id), false);
    assert.deepEqual(afterTrick.trumpOpenEvent, {
      indicator,
      cuts: [
        { player: 2, card: card('9', 'spades') },
        { player: 0, card: indicator },
      ],
    });
  });

  it('reveals the indicator after the first trick on bids of 250 or more', () => {
    const game = makeClosedTrumpGame(250);
    const indicator = game.trumpIndicator;
    assert.ok(indicator);
    const hands = game.hands.map((hand) => [...hand]);
    hands[3] = [card('K', 'clubs')];
    const state: PracticeGame = {
      ...game,
      hands,
      trump: 'spades',
      trumpIndicator: indicator,
      turn: 3,
      currentTrick: [
        practicePlay(0, 'A', 'hearts'),
        practicePlay(1, 'K', 'hearts'),
        practicePlay(2, 'Q', 'hearts'),
      ],
    };

    const afterTrick = playPracticeCard(state, 3, 'K-clubs');
    assert.equal(afterTrick.trumpRevealed, true);
    assert.equal(afterTrick.lastTrick?.[3].revealed, false);
    assert.ok(afterTrick.hands[0].some((item) => item.id === indicator.id));
    assert.deepEqual(afterTrick.trumpOpenEvent, { indicator, cuts: [] });
  });

  it('prevents the trump maker from leading trump on the first trick when seated right of the dealer', () => {
    const game = makeClosedTrumpGame();
    const state: PracticeGame = {
      ...game,
      hands: [
        [card('J', 'spades'), card('A', 'hearts')],
        game.hands[1],
        game.hands[2],
        game.hands[3],
      ],
      turn: 0,
      currentTrick: [],
      tricks: [0, 0],
      trump: 'spades',
      trumpRevealed: false,
      dealer: 3,
    };

    assert.deepEqual(getLegalPracticeCards(state, 0).map((item) => item.id), ['A-hearts']);
  });

  it('opens trump when the maker to the dealer’s right has only trumps to lead', () => {
    const deck = createDeck();
    const spades = deck.filter((item) => item.suit === 'spades');
    const otherSuits = deck.filter((item) => item.suit !== 'spades');
    let nextSpade = 0;
    let nextOther = 9;
    const undealtCards = Array.from({ length: 12 }, (_, index) =>
      [0, 4, 8].includes(index)
        ? spades[3 + nextSpade++]
        : otherSuits[nextOther++],
    );
    const initialGame = startPracticeHand(createTokenLedger(), () => 0.5, 3);
    const auction: PracticeGame = {
      ...initialGame,
      hands: [
        spades.slice(0, 3),
        otherSuits.slice(0, 3),
        otherSuits.slice(3, 6),
        otherSuits.slice(6, 9),
      ],
      undealtCards,
      phase: 'choose-trump',
      currentBid: 160,
      winningBidder: 0,
      turn: 0,
    };

    const playingGame = choosePracticeTrump(auction, 0, spades[0].id);
    assert.equal(playingGame.trump, 'spades');
    assert.equal(playingGame.trumpRevealed, true);
    assert.deepEqual(playingGame.trumpOpenEvent, { indicator: spades[0], cuts: [] });
    assert.equal(playingGame.hands[0].length, 6);
  });

  it('passes the deal right and leads the first trick from the dealer’s right', () => {
    assert.equal(nextDealer(3), 0);
    assert.equal(nextDealer(0), 1);
    assert.throws(() => nextDealer(PLAYER_COUNT), RangeError);

    let auction = startPracticeHand(createTokenLedger(), () => 0.5, 3);
    auction = bidPractice(auction, 0, 160);
    auction = passPracticeBid(auction, 1);
    auction = passPracticeBid(auction, 2);
    auction = bidPractice(auction, 3, 170);
    auction = passPracticeBid(auction, 0);

    assert.equal(auction.phase, 'choose-trump');
    assert.equal(auction.winningBidder, 3);
    assert.equal(choosePracticeTrump(auction, 0, auction.hands[0][0].id), auction);
    const playingGame = choosePracticeTrump(auction, 3, auction.hands[3][0].id);
    assert.equal(playingGame.turn, 0);
  });

  it('redeals when every player passes without opening the auction', () => {
    const initialGame = startPracticeHand(createTokenLedger(), () => 0.5);
    let game = {
      ...initialGame,
      hands: Array.from({ length: PLAYER_COUNT }, () => [
        card('Q', 'spades'),
        card('Q', 'hearts'),
        card('Q', 'clubs'),
      ]),
    };
    for (let player = 0; player < PLAYER_COUNT; player += 1) {
      game = passPracticeBid(game, player, () => 0.5);
    }

    assert.equal(game.phase, 'bidding');
    assert.equal(game.currentBid, null);
    assert.equal(game.notice, 'Everyone passed. A new deal is ready.');
    assert.deepEqual(game.hands.map((hand) => hand.length), [3, 3, 3, 3]);
    assert.deepEqual(game.tokens, createTokenLedger());
  });

  it('requires a qualifying team to open at 160 and allows the opposing team to raise', () => {
    const initialGame = startPracticeHand(createTokenLedger(), () => 0.5);
    const hands = initialGame.hands.map((hand) => [...hand]);
    hands[0] = [card('Q', 'spades'), card('Q', 'hearts'), card('Q', 'clubs')];
    hands[2] = [card('K', 'spades'), card('K', 'hearts'), card('K', 'clubs')];
    const boundaryGame = { ...initialGame, hands };

    assert.equal(mustOpenAtMinimum(boundaryGame, 0), false);
    assert.notEqual(passPracticeBid(boundaryGame, 0), boundaryGame);

    hands[2] = [card('10', 'spades'), card('Q', 'diamonds'), card('K', 'diamonds')];
    const qualifyingGame = { ...boundaryGame, hands };
    assert.equal(mustOpenAtMinimum(qualifyingGame, 0), true);
    assert.equal(passPracticeBid(qualifyingGame, 0), qualifyingGame);
    assert.equal(bidPractice(qualifyingGame, 0, 170), qualifyingGame);

    const openingBid = bidPractice(qualifyingGame, 0, 160);
    assert.equal(openingBid.currentBid, 160);
    assert.equal(mustOpenAtMinimum(openingBid, 2), false);

    const opposingRaise = bidPractice(openingBid, 1, 170);
    assert.equal(opposingRaise.currentBid, 170);
    assert.notEqual(passPracticeBid(opposingRaise, 2), opposingRaise);
  });

  it('makes a computer open at 160 when their partner has more than 9 points', () => {
    const initialGame = startPracticeHand(createTokenLedger(), () => 0.5);
    const hands = initialGame.hands.map((hand) => [...hand]);
    hands[1] = [card('Q', 'spades'), card('Q', 'hearts'), card('Q', 'clubs')];
    hands[3] = [card('10', 'spades'), card('Q', 'diamonds'), card('K', 'diamonds')];
    const auction = { ...initialGame, hands, turn: 1 };

    const opened = takeComputerTurn(auction);
    assert.equal(opened.currentBid, 160);
    assert.equal(opened.winningBidder, 1);
  });

  it('lets a computer raise once with over 60 points and choose its strongest suit', () => {
    const initialGame = startPracticeHand(createTokenLedger(), () => 0.5);
    const hands = initialGame.hands.map((hand) => [...hand]);
    hands[1] = [card('J', 'hearts'), card('9', 'hearts'), card('A', 'spades')];
    const auction = {
      ...initialGame,
      hands,
      currentBid: 160,
      winningBidder: 0,
      turn: 1,
    };

    const raisedBid = takeComputerTurn(auction);
    assert.equal(raisedBid.currentBid, 170);
    assert.equal(raisedBid.winningBidder, 1);
    assert.equal(raisedBid.hasBid[1], true);

    const choosingTrump = {
      ...raisedBid,
      phase: 'choose-trump' as const,
      turn: 1,
    };
    const playingGame = takeComputerTurn(choosingTrump);
    assert.equal(playingGame.trump, 'hearts');
    assert.equal(playingGame.phase, 'playing');
    assert.equal(playingGame.hands[1].length, playingGame.trumpRevealed ? 6 : 5);
    assert.deepEqual(playingGame.hands.filter((_, seat) => seat !== 1).map((hand) => hand.length), [6, 6, 6]);
  });

  it('makes a computer pass when its initial hand has exactly 60 points', () => {
    const initialGame = startPracticeHand(createTokenLedger(), () => 0.5);
    const hands = initialGame.hands.map((hand) => [...hand]);
    hands[1] = [card('J', 'spades'), card('9', 'hearts'), card('10', 'clubs')];
    const auction = {
      ...initialGame,
      hands,
      currentBid: 160,
      winningBidder: 0,
      turn: 1,
    };

    const passed = takeComputerTurn(auction);
    assert.equal(passed.currentBid, 160);
    assert.equal(passed.activeBidders[1], false);
    assert.equal(passed.turn, 2);
  });

  it('plays a complete practice hand and ends the match when a team runs out of tokens', () => {
    const tokens = createTokenLedger();
    tokens.won = [10, 10];
    tokens.lost = [10, 10];
    let game = startPracticeHand(tokens, () => 0.5);
    assert.equal(playPracticeCard(game, 0, game.hands[0][0].id), game);
    game = bidPractice(game, 0, 160, () => 0.5);

    while (game.phase === 'bidding') {
      game = game.turn === 0
        ? passPracticeBid(game, 0, () => 0.5)
        : takeComputerTurn(game, () => 0.5);
    }
    while (game.phase === 'choose-trump') {
      game = game.turn === 0
        ? choosePracticeTrump(game, 0, game.hands[0][0].id)
        : takeComputerTurn(game, () => 0.5);
    }

    while (!game.result) {
      const legal = getLegalPracticeCards(game, game.turn);
      game = playPracticeCard(game, game.turn, legal[0].id);
    }

    assert.equal(game.tricks[0] + game.tricks[1], 6);
    assert.equal(game.tricksByPlayer.reduce((sum, count) => sum + count, 0), 6);
    assert.equal(game.points[0] + game.points[1], TOTAL_CARD_POINTS);
    assert.deepEqual(game.hands.map((hand) => hand.length), [0, 0, 0, 0]);
    const matchWinner = game.matchWinner;
    assert.ok(matchWinner === 0 || matchWinner === 1);
    assert.equal(game.roundWinner, matchWinner);
    assert.equal(game.tokens.lost[1 - matchWinner], 11);
    assert.equal(game.tokens.won[matchWinner], 11);
    assert.match(game.result?.title ?? '', /^Congratulations!/);
  });
});

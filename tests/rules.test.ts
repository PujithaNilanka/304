import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  type Card,
  cardPoints,
  createDeck,
  dealCards,
  getLegalCards,
  resolveTrick,
  scoreContract,
  shuffleDeck,
  TOTAL_CARD_POINTS,
} from '../src/game/rules';
import { playPracticeCard, startPracticeHand } from '../src/game/practice';

const card = (rank: Card['rank'], suit: Card['suit']): Card => ({
  id: `${rank}-${suit}`,
  rank,
  suit,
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

  it('moves tokens according to contract range and success', () => {
    assert.deepEqual(scoreContract(190, 190, 0, [11, 11]), {
      success: true, tokens: [12, 10], winner: 0, tokenTransfer: 1,
    });
    assert.deepEqual(scoreContract(220, 219, 1, [11, 11]), {
      success: false, tokens: [14, 8], winner: 0, tokenTransfer: 3,
    });
    assert.equal(scoreContract(250, 250, 0, [11, 11]).tokenTransfer, 3);
    assert.deepEqual(scoreContract(190, 190, 0, [11, 1]).tokens, [12, 0]);
  });

  it('plays a complete practice hand with legal plays and totals all 304 points', () => {
    let game = startPracticeHand('spades', [11, 11], () => 0.5);
    assert.equal(playPracticeCard(game, 1, game.hands[1][0].id), game);

    while (!game.result) {
      const hand = game.hands[game.turn];
      const legal = getLegalCards(hand, game.currentTrick[0]?.card.suit);
      game = playPracticeCard(game, game.turn, legal[0].id);
    }

    assert.equal(game.tricks[0] + game.tricks[1], 6);
    assert.equal(game.tricksByPlayer.reduce((sum, count) => sum + count, 0), 6);
    assert.equal(game.points[0] + game.points[1], TOTAL_CARD_POINTS);
    assert.deepEqual(game.hands.map((hand) => hand.length), [0, 0, 0, 0]);
    assert.equal(game.tokens[0] + game.tokens[1], 22);
  });
});

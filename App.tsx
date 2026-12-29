import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  type StyleProp,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import {
  type Card,
  type Suit,
  MINIMUM_BID,
  INITIAL_DEAL_CARDS_PER_PLAYER,
  TRICKS_PER_HAND,
  nextDealer,
  nextBid,
  previousBid,
  sortCardsBySuitAndPoints,
} from './src/game/rules';
import {
  type PracticeGame,
  bidPractice,
  canPeekAtFoldedCards,
  choosePracticeTrump,
  getLegalPracticeCards,
  passPracticeBid,
  playPracticeCard,
  PRACTICE_DEALER,
  startPracticeHand,
  takeComputerTurn,
} from './src/game/practice';

const SUIT_MARKS: Record<Suit, string> = {
  spades: '♠',
  clubs: '♣',
  diamonds: '♦',
  hearts: '♥',
};
const SEAT_NAMES = ['You', 'West', 'Partner', 'East'];
const SUIT_NAMES: Record<Suit, string> = {
  spades: 'Spades',
  clubs: 'Clubs',
  diamonds: 'Diamonds',
  hearts: 'Hearts',
};

function CardButton({
  card,
  disabled,
  onPress,
  style,
}: {
  card: Card;
  disabled: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${card.rank} of ${card.suit}`}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        style,
        isRed && styles.redCard,
        pressed && styles.cardPressed,
        disabled && styles.disabledCard,
      ]}
    >
      <Text style={[styles.cardRank, isRed && styles.redText]}>{card.rank}</Text>
      <Text style={[styles.cardSuit, isRed && styles.redText]}>{SUIT_MARKS[card.suit]}</Text>
    </Pressable>
  );
}

function RevealCard({ card }: { card: Card }) {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  return (
    <View style={[styles.card, styles.revealCard, isRed && styles.redCard]}>
      <Text style={[styles.revealCardRank, isRed && styles.redText]}>{card.rank}</Text>
      <Text style={[styles.revealCardSuit, isRed && styles.redText]}>{SUIT_MARKS[card.suit]}</Text>
    </View>
  );
}

function TeamScore({
  name,
  points,
  tokens,
  highlighted,
}: {
  name: string;
  points: number;
  tokens: number;
  highlighted: boolean;
}) {
  return (
    <View style={[styles.scoreTeam, highlighted && styles.highlightedScore]}>
      <Text style={styles.scoreName}>{name}</Text>
      <Text style={styles.scorePoints}>{points}<Text style={styles.scoreUnit}> pts</Text></Text>
      <Text style={styles.scoreMeta}>{tokens} tokens</Text>
    </View>
  );
}

function TrickWinMarkers({ count }: { count: number }) {
  if (count === 0) return null;

  return (
    <View
      accessible
      accessibilityLabel={`${count} trick${count === 1 ? '' : 's'} won`}
      style={styles.trickWinMarkers}
    >
      {Array.from({ length: count }, (_, trickIndex) => (
        <View
          key={trickIndex}
          style={[
            styles.trickWinMarker,
            trickIndex > 0 && styles.trickWinMarkerGap,
          ]}
        >
          {Array.from({ length: 4 }, (_, cardIndex) => (
            <View
              key={cardIndex}
              style={[
                styles.trickMarkerCard,
                {
                  left: cardIndex * 1.4,
                  transform: [{ rotate: `${(cardIndex - 1.5) * 8}deg` }],
                },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function SeatPanel({
  game,
  player,
  position,
}: {
  game: PracticeGame;
  player: number;
  position: 'top' | 'side' | 'bottom';
}) {
  const indicatorReserved = player === game.trumpMaker
    && game.trumpIndicator !== null
    && !game.trumpRevealed
    && !game.indicatorPlayed;
  const handSize = game.hands[player].length + (indicatorReserved ? 1 : 0);
  const bidRole = game.winningBidder === player
    ? game.phase === 'bidding' ? 'HIGH BID' : 'TRUMP MAKER'
    : null;
  return (
    <View
      style={[
        styles.seatPanel,
        position === 'top' && styles.topSeat,
        position === 'side' && styles.sideSeat,
        position === 'bottom' && styles.bottomSeat,
        game.turn === player && !game.result && styles.activeSeat,
      ]}
    >
      <View style={[styles.avatar, player === 0 && styles.userAvatar]}>
        <Text style={styles.avatarText}>{player === 0 ? 'YOU' : player === 2 ? 'P' : 'AI'}</Text>
      </View>
      <View style={styles.seatDetails}>
        <Text numberOfLines={1} style={styles.seatName}>{SEAT_NAMES[player]}</Text>
        <Text style={styles.seatMeta}>{game.tricksByPlayer[player]} tricks</Text>
        <TrickWinMarkers count={game.tricksByPlayer[player]} />
        {bidRole ? (
          <View style={styles.bidRoleBadge}>
            <Text style={styles.bidRoleText}>{bidRole}</Text>
          </View>
        ) : null}
      </View>
      {player !== 0 && handSize > 0 ? (
        <View style={styles.backStack} accessibilityLabel={`${handSize} cards`}>
          <View style={styles.backCard} />
          <View style={[styles.backCard, styles.backCardFront]}>
            <Text style={styles.backCount}>{handSize}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default function App() {
  const [game, setGame] = useState<PracticeGame | null>(null);
  const [tokens, setTokens] = useState<[number, number]>([11, 11]);
  const [openingBid, setOpeningBid] = useState(MINIMUM_BID);
  const [dealer, setDealer] = useState(PRACTICE_DEALER);
  const [indicatorPeeked, setIndicatorPeeked] = useState(false);
  const [foldedCardsPeeked, setFoldedCardsPeeked] = useState(false);

  useEffect(() => {
    if (game?.notice) setOpeningBid(MINIMUM_BID);
  }, [game?.notice]);

  useEffect(() => {
    setIndicatorPeeked(false);
  }, [game?.trumpIndicator?.id, game?.trumpMaker, game?.trumpRevealed, game?.indicatorPlayed]);

  useEffect(() => {
    setFoldedCardsPeeked(false);
  }, [game?.currentTrick.length, game?.lastTrick, game?.trumpMaker]);

  useEffect(() => {
    if (!game || game.result || game.turn === 0) return;
    const timer = setTimeout(() => {
      setGame((current) => {
        if (!current || current.result || current.turn === 0) return current;
        if (current.phase !== 'playing') return takeComputerTurn(current);
        const legal = getLegalPracticeCards(current, current.turn);
        const card = legal[Math.floor(Math.random() * legal.length)];
        if (!card) throw new Error(`Player ${current.turn} has no legal cards to play.`);
        return playPracticeCard(current, current.turn, card.id);
      });
    }, 650);
    return () => clearTimeout(timer);
  }, [game]);

  const startHand = () => {
    setOpeningBid(MINIMUM_BID);
    setGame(startPracticeHand(tokens, Math.random, dealer));
  };

  const finishAndContinue = () => {
    if (!game) return;

    const nextHandDealer = nextDealer(game.dealer);
    setDealer(nextHandDealer);
    if (game.matchWinner !== null) {
      setTokens([11, 11]);
      setGame(null);
      return;
    }

    setTokens(game.tokens);
    setOpeningBid(MINIMUM_BID);
    setGame(startPracticeHand(game.tokens, Math.random, nextHandDealer));
  };

  const visibleTrick = game?.phase === 'playing'
    ? game.currentTrick.length ? game.currentTrick : game.lastTrick ?? []
    : [];
  const peekableFoldedCards = game && canPeekAtFoldedCards(game, 0)
    ? visibleTrick.filter(({ player, faceDown, revealed }) => player !== 0 && faceDown && !revealed)
    : [];
  const foldedCardsArePeeked = foldedCardsPeeked && peekableFoldedCards.length > 0;
  const userLegal = game?.phase === 'playing'
    ? getLegalPracticeCards(game, 0)
    : [];
  const userCanPlay = game?.phase === 'playing' && game.turn === 0 && !game.result;
  const userCanChooseTrump = game?.phase === 'choose-trump' && game.turn === 0;
  const userIndicatorReserved = game?.trumpMaker === 0
    && game.trumpIndicator !== null
    && !game.trumpRevealed
    && !game.indicatorPlayed;
  const userHandSize = game
    ? game.hands[0].length + (userIndicatorReserved ? 1 : 0)
    : 0;
  const userIndicatorPlayable = userCanPlay
    && userIndicatorReserved
    && userLegal.some((card) => card.id === game?.trumpIndicator?.id);
  const sortedUserHand = game ? sortCardsBySuitAndPoints(game.hands[0]) : [];
  const trumpOpenEvent = game?.trumpOpenEvent;
  const indicatorCut = trumpOpenEvent?.cuts.find(
    ({ card }) => card.id === trumpOpenEvent.indicator.id,
  );
  const otherCutCards = trumpOpenEvent?.cuts.filter(
    ({ card }) => card.id !== trumpOpenEvent.indicator.id,
  ) ?? [];
  const resultToneStyle = game?.roundWinner === 0
    ? styles.winningResultText
    : game?.roundWinner === 1
      ? styles.losingResultText
      : null;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {!game ? (
        <ScrollView contentContainerStyle={styles.welcome}>
          <Text style={styles.eyebrow}>SRI LANKAN CARD GAME</Text>
          <Text style={styles.title}>304</Text>
          <Text style={styles.pronunciation}>three-nought-four</Text>
          <Text style={styles.intro}>
            A partnership game of tricks, trump and teamwork. Deal the first cards,
            bid for the contract and play a practice hand against three computer players.
          </Text>
          <View style={styles.practiceNote}>
            <Text style={styles.noteTitle}>PRACTICE TABLE</Text>
            <Text style={styles.noteText}>
              24 cards (7s and 8s removed) · 6 tricks
            </Text>
            <Text style={styles.noteText}>
              Deal {INITIAL_DEAL_CARDS_PER_PLAYER} cards each, bid from 160, then choose trump.
              11 tokens per team.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={startHand}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.suitPressed]}
          >
            <Text style={styles.primaryButtonText}>Deal &amp; bid</Text>
          </Pressable>
          <Text style={styles.tokenSummary}>Your team: {tokens[0]} tokens  ·  Opponents: {tokens[1]}</Text>
        </ScrollView>
      ) : (
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <View>
              <Text style={styles.eyebrow}>PRACTICE TABLE</Text>
              <Text style={styles.tableTitle}>304</Text>
            </View>
          </View>

          <View style={styles.scoreRow}>
            <TeamScore
              name="YOUR TEAM"
              points={game.points[0]}
              tokens={game.tokens[0]}
              highlighted={game.turn % 2 === 0 && !game.result}
            />
            <View style={styles.trumpPill}>
              <Text style={styles.trumpLabel}>
                {game.phase === 'bidding'
                  ? 'BIDDING'
                  : game.trumpRevealed
                    ? 'TRUMP OPEN'
                    : game.trumpMaker !== null ? 'CLOSED TRUMP' : 'CONTRACT'}
              </Text>
              <Text style={styles.contractBid}>
                {game.currentBid === null ? `${openingBid} pts` : `${game.currentBid} pts`}
              </Text>
              <Text style={styles.trumpValue}>
                {game.trumpRevealed && game.trump
                  ? `${SUIT_MARKS[game.trump]} ${SUIT_NAMES[game.trump]}`
                  : game.trumpMaker !== null ? 'Trump hidden' : 'Trump pending'}
              </Text>
            </View>
            <TeamScore
              name="OPPONENTS"
              points={game.points[1]}
              tokens={game.tokens[1]}
              highlighted={game.turn % 2 === 1 && !game.result}
            />
          </View>

          {trumpOpenEvent ? (
            <View style={styles.trumpOpenNotice}>
              <Text style={styles.trumpOpenTitle}>TRUMP OPENED</Text>
              <View style={styles.trumpOpenCardRow}>
                <View style={styles.revealCardGroup}>
                  <Text numberOfLines={1} style={styles.revealCardLabel}>
                    {indicatorCut ? 'FOLDED · CUT' : 'FOLDED TRUMP'}
                  </Text>
                  <RevealCard card={trumpOpenEvent.indicator} />
                </View>
                {otherCutCards.map(({ player, card }) => (
                  <View key={`${player}-${card.id}`} style={styles.revealCardGroup}>
                    <Text numberOfLines={1} style={styles.revealCardLabel}>
                      CUT · {SEAT_NAMES[player].toUpperCase()}
                    </Text>
                    <RevealCard card={card} />
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.topSeatArea}>
            <SeatPanel game={game} player={2} position="top" />
          </View>

          <View style={[styles.middleRow, game.phase !== 'playing' && styles.auctionMiddleRow]}>
            <SeatPanel game={game} player={1} position="side" />
            <View style={styles.tableCenter}>
              {game.result ? (
                <View style={styles.resultMessage}>
                  <Text style={[styles.turnText, styles.resultTitle, resultToneStyle]}>
                    {game.result.title}
                  </Text>
                  <Text style={[styles.turnText, styles.resultDetail, resultToneStyle]}>
                    {game.result.points}
                  </Text>
                  <Text style={[styles.turnText, styles.resultDetail, resultToneStyle]}>
                    {game.result.tokens}
                  </Text>
                </View>
              ) : (
                <Text style={styles.turnText}>
                  {game.phase === 'bidding'
                    ? game.turn === 0 ? 'Your turn to bid' : `${SEAT_NAMES[game.turn]} is bidding…`
                    : game.phase === 'choose-trump'
                      ? game.turn === 0 ? 'Choose the trump suit' : `${SEAT_NAMES[game.turn]} is choosing trump…`
                      : userCanPlay ? 'Your move' : `${SEAT_NAMES[game.turn]} is playing…`}
                </Text>
              )}
              <View
                style={[
                  styles.trickBoard,
                  game.phase !== 'playing' && styles.auctionBoard,
                ]}
              >
                {game.phase === 'bidding' ? (
                  <View style={styles.auctionSummary}>
                    <Text style={styles.auctionHeading}>
                      {game.notice ?? (game.currentBid === null ? 'Opening bid' : 'Current bid')}
                    </Text>
                    <Text style={styles.auctionBid}>
                      {game.currentBid === null ? `${openingBid} points` : `${game.currentBid} points`}
                    </Text>
                    {game.winningBidder !== null ? (
                      <Text style={styles.auctionLeader}>
                        {SEAT_NAMES[game.winningBidder]} is leading
                      </Text>
                    ) : null}
                  </View>
                ) : game.phase === 'choose-trump' ? (
                  <Text style={styles.emptyTable}>
                    {game.turn === 0 ? 'Choose a card to set the hidden trump' : `${SEAT_NAMES[game.turn]} is choosing a hidden trump`}
                  </Text>
                ) : visibleTrick.length === 0 ? (
                  <Text style={styles.emptyTable}>Lead a card to start</Text>
                ) : visibleTrick.map(({ player, card, faceDown, revealed }) => (
                  <View
                    key={`${player}-${card.id}`}
                    style={[
                      styles.trickCard,
                      player === 0 && styles.playBottom,
                      player === 1 && styles.playLeft,
                      player === 2 && styles.playTop,
                      player === 3 && styles.playRight,
                    ]}
                  >
                    {faceDown && !revealed && !(foldedCardsArePeeked && player !== 0) ? (
                      <View
                        accessibilityLabel="Face-down card"
                        style={[styles.card, styles.tableCard, styles.faceDownTableCard]}
                      >
                        <Text style={styles.faceDownCardText}>?</Text>
                      </View>
                    ) : (
                      <CardButton card={card} disabled onPress={() => undefined} style={styles.tableCard} />
                    )}
                  </View>
                ))}
              </View>
              {peekableFoldedCards.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={foldedCardsPeeked ? 'Hide peeked folded cards' : 'Peek at folded cards'}
                  accessibilityState={{ selected: foldedCardsPeeked }}
                  onPress={() => setFoldedCardsPeeked((peeked) => !peeked)}
                  style={({ pressed }) => [
                    styles.peekFoldedButton,
                    pressed && styles.suitPressed,
                  ]}
                >
                  <Text style={styles.peekIndicatorText}>
                    {foldedCardsPeeked ? 'HIDE FOLDED CARDS' : `PEEK FOLDED CARDS (${peekableFoldedCards.length})`}
                  </Text>
                </Pressable>
              ) : null}
              {game.phase === 'bidding' && game.turn === 0 && !game.result ? (
                <>
                  {game.currentBid === null ? (
                    <View style={styles.openingBidSelector}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Decrease opening bid"
                        disabled={openingBid === MINIMUM_BID}
                        onPress={() => setOpeningBid((current) => previousBid(current))}
                        style={({ pressed }) => [
                          styles.bidAdjustButton,
                          pressed && styles.suitPressed,
                          openingBid === MINIMUM_BID && styles.bidAdjustDisabled,
                        ]}
                      >
                        <Text style={styles.bidAdjustText}>-</Text>
                      </Pressable>
                      <View style={styles.openingBidValue}>
                        <Text style={styles.openingBidAmount}>{openingBid}</Text>
                        <Text style={styles.openingBidUnit}>pts</Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Increase opening bid"
                        disabled={nextBid(openingBid) === null}
                        onPress={() => setOpeningBid((current) => nextBid(current) ?? current)}
                        style={({ pressed }) => [
                          styles.bidAdjustButton,
                          pressed && styles.suitPressed,
                          nextBid(openingBid) === null && styles.bidAdjustDisabled,
                        ]}
                      >
                        <Text style={styles.bidAdjustText}>+</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  <View style={styles.auctionActions}>
                    {nextBid(game.currentBid) !== null ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setGame((current) => {
                          if (!current) return current;
                          const bid = current.currentBid === null
                            ? openingBid
                            : nextBid(current.currentBid);
                          return bid === null ? current : bidPractice(current, 0, bid);
                        })}
                        style={({ pressed }) => [styles.bidButton, pressed && styles.suitPressed]}
                      >
                        <Text style={styles.bidButtonText}>
                          {game.currentBid === null
                            ? `Bid ${openingBid}`
                            : `Raise to ${nextBid(game.currentBid)}`}
                        </Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setGame((current) => current
                        ? passPracticeBid(current, 0)
                        : current)}
                      style={({ pressed }) => [styles.passButton, pressed && styles.suitPressed]}
                    >
                      <Text style={styles.passButtonText}>Pass</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
              {game.phase === 'playing' ? (
                <Text style={styles.trickCount}>
                  {game.tricks[0] + game.tricks[1]} / {TRICKS_PER_HAND} tricks
                </Text>
              ) : null}
              {game.result ? (
                <Pressable style={styles.primaryButton} onPress={finishAndContinue}>
                  <Text style={styles.primaryButtonText}>
                    {game.matchWinner === null ? 'Next hand' : 'Main menu'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <SeatPanel game={game} player={3} position="side" />
          </View>

          <View style={styles.userArea}>
            <View style={styles.handArea}>
              <View style={styles.handHeader}>
                <Text style={styles.handLabel}>
                  {game.phase === 'playing' ? 'YOUR HAND' : `YOUR ${INITIAL_DEAL_CARDS_PER_PLAYER} CARDS`}
                </Text>
                <Text style={styles.handCount}>{userHandSize} cards</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hand}>
                {sortedUserHand.map((card, index) => {
                  const legal = userLegal.some((candidate) => candidate.id === card.id);
                  const center = (sortedUserHand.length - 1) / 2;
                  const fan = index - center;
                  return (
                    <CardButton
                      key={card.id}
                      card={card}
                      disabled={!userCanChooseTrump && (!userCanPlay || !legal)}
                      style={[
                        styles.fanCard,
                        {
                          zIndex: index + 1,
                          marginLeft: index === 0 ? 0 : -19,
                          transform: [
                            { translateY: Math.abs(fan) * 4 },
                            { rotate: `${fan * 4}deg` },
                          ],
                        },
                        userCanPlay && !legal && styles.illegalCard,
                      ]}
                      onPress={() => setGame((current) => {
                        if (!current) return current;
                        return current.phase === 'choose-trump'
                          ? choosePracticeTrump(current, 0, card.id)
                          : playPracticeCard(current, 0, card.id);
                      })}
                    />
                  );
                })}
                {userIndicatorReserved && game?.trumpIndicator ? (
                  <View style={styles.indicatorGroup}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={indicatorPeeked ? 'Hide folded trump card' : 'Peek at folded trump card'}
                      onPress={() => setIndicatorPeeked((peeked) => !peeked)}
                      style={({ pressed }) => [
                        styles.peekIndicatorButton,
                        pressed && styles.suitPressed,
                      ]}
                    >
                      <Text style={styles.peekIndicatorText}>{indicatorPeeked ? 'HIDE' : 'PEEK'}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Play the hidden trump indicator"
                      disabled={!userIndicatorPlayable}
                      onPress={() => setGame((current) => current?.trumpIndicator
                        ? playPracticeCard(current, 0, current.trumpIndicator.id)
                        : current)}
                      style={({ pressed }) => [
                        styles.fanCard,
                        styles.trumpIndicatorCard,
                        indicatorPeeked && styles.peekedTrumpIndicatorCard,
                        indicatorPeeked
                          && (game.trumpIndicator?.suit === 'hearts' || game.trumpIndicator?.suit === 'diamonds')
                          && styles.redCard,
                        pressed && userIndicatorPlayable && styles.cardPressed,
                        !userIndicatorPlayable && !indicatorPeeked && styles.indicatorDisabled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.indicatorMark,
                          indicatorPeeked && styles.peekedIndicatorText,
                          indicatorPeeked && (game.trumpIndicator.suit === 'hearts' || game.trumpIndicator.suit === 'diamonds') && styles.redText,
                        ]}
                      >
                        {indicatorPeeked ? game.trumpIndicator.rank : '?'}
                      </Text>
                      <Text
                        style={[
                          styles.indicatorLabel,
                          indicatorPeeked && styles.peekedIndicatorText,
                          indicatorPeeked && (game.trumpIndicator.suit === 'hearts' || game.trumpIndicator.suit === 'diamonds') && styles.redText,
                        ]}
                      >
                        {indicatorPeeked ? SUIT_MARKS[game.trumpIndicator.suit] : 'TRUMP'}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </ScrollView>
            </View>
            <SeatPanel game={game} player={0} position="bottom" />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#102a22', paddingTop: 52 },
  welcome: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 26, paddingBottom: 30 },
  eyebrow: { color: '#9bc8ae', fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  title: { color: '#f5edda', fontSize: 78, fontWeight: '800', letterSpacing: -4, marginTop: 8 },
  pronunciation: { color: '#d8b56d', fontSize: 17, letterSpacing: 1.5, marginTop: -4 },
  intro: { color: '#d6e0d8', fontSize: 16, lineHeight: 24, marginTop: 25, maxWidth: 450 },
  practiceNote: { backgroundColor: '#19392e', borderColor: '#315342', borderRadius: 16, borderWidth: 1, marginTop: 27, padding: 17 },
  noteTitle: { color: '#d8b56d', fontSize: 11, fontWeight: '800', letterSpacing: 1.6 },
  noteText: { color: '#d6e0d8', fontSize: 13, lineHeight: 19, marginTop: 8 },
  suitPressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  redText: { color: '#bd4650' },
  tokenSummary: { color: '#9bc8ae', fontSize: 12, marginTop: 20, textAlign: 'center' },
  table: { flex: 1, paddingHorizontal: 12, paddingBottom: 12 },
  tableHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  tableTitle: { color: '#f5edda', fontSize: 27, fontWeight: '800', letterSpacing: -1 },
  scoreRow: { alignItems: 'center', backgroundColor: '#19392e', borderColor: '#315342', borderRadius: 16, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingHorizontal: 8, paddingVertical: 7 },
  scoreTeam: { alignItems: 'center', borderColor: 'transparent', borderRadius: 10, borderWidth: 1, flex: 1, paddingHorizontal: 3, paddingVertical: 4 },
  highlightedScore: { borderColor: '#d8b56d' },
  scoreName: { color: '#c6d6ca', fontSize: 8, fontWeight: '800', letterSpacing: 0.6 },
  scorePoints: { color: '#f5edda', fontSize: 17, fontWeight: '800', marginTop: 2 },
  scoreUnit: { color: '#9bc8ae', fontSize: 9, fontWeight: '500' },
  scoreMeta: { color: '#9bc8ae', fontSize: 9, marginTop: 1 },
  trumpPill: { alignItems: 'center', backgroundColor: '#102a22', borderColor: '#d8b56d', borderRadius: 12, borderWidth: 1, minWidth: 96, paddingHorizontal: 8, paddingVertical: 5 },
  trumpLabel: { color: '#d8b56d', fontSize: 8, fontWeight: '800', letterSpacing: 1 },
  contractBid: { color: '#f5edda', fontSize: 12, fontWeight: '800', marginTop: 2 },
  trumpValue: { color: '#f5edda', fontSize: 10, fontWeight: '700', marginTop: 1 },
  trumpOpenNotice: { alignItems: 'center', backgroundColor: '#19392e', borderColor: '#d8b56d', borderRadius: 10, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 5, paddingHorizontal: 8, paddingVertical: 4 },
  trumpOpenTitle: { color: '#d8b56d', fontSize: 9, fontWeight: '900', letterSpacing: 0.6 },
  trumpOpenCardRow: { alignItems: 'center', flexDirection: 'row', gap: 5 },
  revealCardGroup: { alignItems: 'center' },
  revealCardLabel: { color: '#c6d6ca', fontSize: 7, fontWeight: '800', maxWidth: 65, marginBottom: 2 },
  revealCard: { height: 48, marginRight: 0, width: 35, borderRadius: 6 },
  revealCardRank: { color: '#1b352a', fontSize: 15, fontWeight: '800' },
  revealCardSuit: { color: '#1b352a', fontSize: 14, marginTop: -2 },
  topSeatArea: { alignItems: 'center', justifyContent: 'center', minHeight: 68, paddingVertical: 5 },
  middleRow: { alignItems: 'center', flex: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: 260 },
  auctionMiddleRow: { flex: 0, minHeight: 205 },
  tableCenter: { alignItems: 'center', flex: 1, justifyContent: 'center', minWidth: 0 },
  resultMessage: { alignItems: 'center', gap: 2, maxWidth: '100%' },
  turnText: { color: '#f5edda', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  resultTitle: { fontSize: 14 },
  resultDetail: { fontSize: 10 },
  winningResultText: { color: '#9bc8ae' },
  losingResultText: { color: '#ff8b8b' },
  trickBoard: { alignItems: 'center', backgroundColor: '#164334', borderColor: '#3b6d55', borderRadius: 32, borderWidth: 1, justifyContent: 'center', marginTop: 8, minHeight: 235, overflow: 'hidden', width: '100%' },
  auctionBoard: { borderRadius: 22, minHeight: 130 },
  emptyTable: { color: '#a7c8b3', fontSize: 12 },
  auctionSummary: { alignItems: 'center', paddingHorizontal: 10 },
  auctionHeading: { color: '#a7c8b3', fontSize: 12, textAlign: 'center' },
  auctionBid: { color: '#f5edda', fontSize: 30, fontWeight: '800', marginTop: 8 },
  auctionLeader: { color: '#d8b56d', fontSize: 12, fontWeight: '700', marginTop: 4 },
  openingBidSelector: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'center', marginTop: 9 },
  bidAdjustButton: { alignItems: 'center', backgroundColor: '#19392e', borderColor: '#527b62', borderRadius: 9, borderWidth: 1, height: 38, justifyContent: 'center', width: 42 },
  bidAdjustDisabled: { opacity: 0.45 },
  bidAdjustText: { color: '#f5edda', fontSize: 20, fontWeight: '800' },
  openingBidValue: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'center', minWidth: 75 },
  openingBidAmount: { color: '#f5edda', fontSize: 18, fontWeight: '800' },
  openingBidUnit: { color: '#9bc8ae', fontSize: 10, marginLeft: 3 },
  auctionActions: { flexDirection: 'row', gap: 7, marginTop: 10, paddingHorizontal: 5, width: '100%' },
  bidButton: { alignItems: 'center', backgroundColor: '#d8b56d', borderRadius: 9, flex: 1, justifyContent: 'center', minHeight: 38, paddingHorizontal: 5 },
  bidButtonText: { color: '#1b352a', fontSize: 11, fontWeight: '800' },
  passButton: { alignItems: 'center', backgroundColor: '#19392e', borderColor: '#527b62', borderRadius: 9, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 38 },
  passButtonText: { color: '#f5edda', fontSize: 11, fontWeight: '800' },
  trickCard: { alignItems: 'center', position: 'absolute' },
  playTop: { left: '50%', marginLeft: -25, top: 6 },
  playBottom: { bottom: 6, left: '50%', marginLeft: -25 },
  playLeft: { left: 4, marginTop: -36, top: '50%' },
  playRight: { marginTop: -36, right: 4, top: '50%' },
  tableCard: { height: 70, marginRight: 0, width: 50 },
  faceDownTableCard: { alignItems: 'center', backgroundColor: '#274c3b', borderColor: '#d8b56d', justifyContent: 'center' },
  faceDownCardText: { color: '#fff1ca', fontSize: 24, fontWeight: '800' },
  trickCount: { color: '#9bc8ae', fontSize: 10, marginTop: 7 },
  seatPanel: { alignItems: 'center', backgroundColor: '#19392e', borderColor: '#315342', borderRadius: 13, borderWidth: 1, flexDirection: 'row', gap: 7, paddingHorizontal: 9, paddingVertical: 7 },
  topSeat: { minWidth: 140 },
  sideSeat: { flexDirection: 'column', gap: 4, paddingHorizontal: 4, paddingVertical: 7, width: 58 },
  bottomSeat: { alignSelf: 'center', minWidth: 150 },
  activeSeat: { borderColor: '#d8b56d' },
  trickWinMarkers: { alignItems: 'center', flexDirection: 'row', height: 14, marginTop: 3 },
  trickWinMarker: { height: 14, position: 'relative', width: 9 },
  trickWinMarkerGap: { marginLeft: 1 },
  trickMarkerCard: { backgroundColor: '#f5edda', borderColor: '#d8b56d', borderRadius: 1, borderWidth: 1, height: 9, position: 'absolute', top: 2, width: 4.5 },
  avatar: { alignItems: 'center', backgroundColor: '#527b62', borderColor: '#9bc8ae', borderRadius: 20, borderWidth: 1, height: 36, justifyContent: 'center', width: 36 },
  userAvatar: { backgroundColor: '#926d33', borderColor: '#e6c878' },
  avatarText: { color: '#fff7e3', fontSize: 9, fontWeight: '900' },
  seatDetails: { flexShrink: 1 },
  seatName: { color: '#f5edda', fontSize: 11, fontWeight: '800', maxWidth: 78 },
  seatMeta: { color: '#a8c8b2', fontSize: 9, marginTop: 2 },
  bidRoleBadge: { alignSelf: 'flex-start', backgroundColor: '#102a22', borderColor: '#d8b56d', borderRadius: 5, borderWidth: 1, marginTop: 3, paddingHorizontal: 4, paddingVertical: 1 },
  bidRoleText: { color: '#d8b56d', fontSize: 7, fontWeight: '900', letterSpacing: 0.4 },
  backStack: { height: 30, marginLeft: 'auto', position: 'relative', width: 32 },
  backCard: { backgroundColor: '#274c3b', borderColor: '#d8b56d', borderRadius: 4, borderWidth: 1, height: 27, left: 2, position: 'absolute', top: 1, transform: [{ rotate: '-10deg' }], width: 18 },
  backCardFront: { alignItems: 'center', justifyContent: 'center', left: 11, top: 3, transform: [{ rotate: '8deg' }] },
  backCount: { color: '#fff1ca', fontSize: 9, fontWeight: '800' },
  userArea: { paddingTop: 4 },
  handArea: { borderTopColor: '#315342', borderTopWidth: 1, paddingTop: 8 },
  handHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 5 },
  handLabel: { color: '#d6e0d8', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  handCount: { color: '#9bc8ae', fontSize: 10 },
  hand: { alignItems: 'flex-end', minHeight: 108, paddingHorizontal: 7, paddingTop: 5 },
  fanCard: { height: 88, marginRight: 0, width: 59 },
  peekFoldedButton: { alignItems: 'center', backgroundColor: '#19392e', borderColor: '#d8b56d', borderRadius: 6, borderWidth: 1, marginTop: 6, paddingHorizontal: 8, paddingVertical: 4 },
  indicatorGroup: { alignItems: 'center', marginLeft: 8 },
  peekIndicatorButton: { alignItems: 'center', backgroundColor: '#19392e', borderColor: '#527b62', borderRadius: 5, borderWidth: 1, justifyContent: 'center', marginBottom: 3, minWidth: 49, paddingHorizontal: 4, paddingVertical: 2 },
  peekIndicatorText: { color: '#d8b56d', fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  trumpIndicatorCard: { alignItems: 'center', backgroundColor: '#274c3b', borderColor: '#d8b56d', borderRadius: 8, borderWidth: 1, justifyContent: 'center' },
  peekedTrumpIndicatorCard: { backgroundColor: '#f5edda', borderColor: '#e4d8bb' },
  peekedIndicatorText: { color: '#1b352a' },
  indicatorMark: { color: '#fff1ca', fontSize: 24, fontWeight: '800' },
  indicatorLabel: { color: '#d8b56d', fontSize: 7, fontWeight: '900', letterSpacing: 0.6 },
  indicatorDisabled: { opacity: 0.55 },
  illegalCard: { opacity: 0.55 },
  redCard: { backgroundColor: '#fff7f0' },
  card: { alignItems: 'center', backgroundColor: '#f5edda', borderColor: '#e4d8bb', borderRadius: 8, borderWidth: 1, height: 76, justifyContent: 'center', marginRight: 6, width: 53 },
  cardPressed: { transform: [{ translateY: -7 }] },
  disabledCard: { opacity: 1 },
  cardRank: { color: '#1b352a', fontSize: 20, fontWeight: '800' },
  cardSuit: { color: '#1b352a', fontSize: 19, marginTop: -2 },
  primaryButton: { backgroundColor: '#d8b56d', borderRadius: 12, marginTop: 17, paddingHorizontal: 23, paddingVertical: 12 },
  primaryButtonText: { color: '#1b352a', fontSize: 14, fontWeight: '800' },
});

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
  TRICKS_PER_HAND,
  SUITS,
  getLegalCards,
} from './src/game/rules';
import { type PracticeGame, playPracticeCard, startPracticeHand } from './src/game/practice';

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

function SeatPanel({
  game,
  player,
  position,
}: {
  game: PracticeGame;
  player: number;
  position: 'top' | 'side' | 'bottom';
}) {
  const handSize = game.hands[player].length;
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

  useEffect(() => {
    if (!game || game.result || game.turn === 0) return;
    const timer = setTimeout(() => {
      setGame((current) => {
        if (!current || current.result || current.turn === 0) return current;
        const hand = current.hands[current.turn];
        const legal = getLegalCards(hand, current.currentTrick[0]?.card.suit);
        const card = legal[Math.floor(Math.random() * legal.length)];
        return card ? playPracticeCard(current, current.turn, card.id) : current;
      });
    }, 650);
    return () => clearTimeout(timer);
  }, [game]);

  const startHand = (trump: Suit) => {
    setGame(startPracticeHand(trump, tokens));
  };

  const finishAndContinue = () => {
    if (game) setTokens(game.matchWinner === null ? game.tokens : [11, 11]);
    setGame(null);
  };

  const visibleTrick = game?.currentTrick.length
    ? game.currentTrick
    : game?.lastTrick ?? [];
  const userLegal = game
    ? getLegalCards(game.hands[0], game.currentTrick[0]?.card.suit)
    : [];
  const userCanPlay = game?.turn === 0 && !game.result;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {!game ? (
        <ScrollView contentContainerStyle={styles.welcome}>
          <Text style={styles.eyebrow}>SRI LANKAN CARD GAME</Text>
          <Text style={styles.title}>304</Text>
          <Text style={styles.pronunciation}>three-nought-four</Text>
          <Text style={styles.intro}>
            A partnership game of tricks, trump and teamwork. Pick a trump suit to
            play a practice hand against three computer players.
          </Text>
          <View style={styles.practiceNote}>
            <Text style={styles.noteTitle}>PRACTICE TABLE</Text>
            <Text style={styles.noteText}>
              Open trumps · 24 cards (7s and 8s removed) · 6 tricks
            </Text>
            <Text style={styles.noteText}>
              Fixed 160-point contract · 11 tokens per team. Bidding and closed-trump rules are coming later.
            </Text>
          </View>
          <Text style={styles.sectionLabel}>CHOOSE TRUMP</Text>
          <View style={styles.suitGrid}>
            {SUITS.map((suit) => {
              const isRed = suit === 'hearts' || suit === 'diamonds';
              return (
                <Pressable
                  key={suit}
                  accessibilityRole="button"
                  onPress={() => startHand(suit)}
                  style={({ pressed }) => [styles.suitButton, pressed && styles.suitPressed]}
                >
                  <Text style={[styles.suitMark, isRed && styles.redText]}>{SUIT_MARKS[suit]}</Text>
                  <Text style={styles.suitName}>{SUIT_NAMES[suit]}</Text>
                </Pressable>
              );
            })}
          </View>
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
              <Text style={styles.trumpLabel}>TRUMP</Text>
              <Text style={styles.trumpValue}>
                {SUIT_MARKS[game.trump]} {SUIT_NAMES[game.trump]}
              </Text>
            </View>
            <TeamScore
              name="OPPONENTS"
              points={game.points[1]}
              tokens={game.tokens[1]}
              highlighted={game.turn % 2 === 1 && !game.result}
            />
          </View>

          <View style={styles.topSeatArea}>
            <SeatPanel game={game} player={2} position="top" />
          </View>

          <View style={styles.middleRow}>
            <SeatPanel game={game} player={1} position="side" />
            <View style={styles.tableCenter}>
              <Text style={styles.turnText}>
                {game.result
                  ? game.result
                  : userCanPlay
                    ? 'Your move'
                    : `${SEAT_NAMES[game.turn]} is playing…`}
              </Text>
              <View style={styles.trickBoard}>
                {visibleTrick.length === 0 ? (
                  <Text style={styles.emptyTable}>Lead a card to start</Text>
                ) : visibleTrick.map(({ player, card }) => (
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
                    <CardButton card={card} disabled onPress={() => undefined} style={styles.tableCard} />
                  </View>
                ))}
              </View>
              <Text style={styles.trickCount}>
                {game.tricks[0] + game.tricks[1]} / {TRICKS_PER_HAND} tricks
              </Text>
              {game.result ? (
                <Pressable style={styles.primaryButton} onPress={finishAndContinue}>
                  <Text style={styles.primaryButtonText}>
                    {game.matchWinner === null ? 'Next hand' : 'Start new match'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <SeatPanel game={game} player={3} position="side" />
          </View>

          <View style={styles.userArea}>
            <View style={styles.handArea}>
              <View style={styles.handHeader}>
                <Text style={styles.handLabel}>YOUR HAND</Text>
                <Text style={styles.handCount}>{game.hands[0].length} cards</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hand}>
                {game.hands[0].map((card, index) => {
                  const legal = userLegal.some((candidate) => candidate.id === card.id);
                  const center = (game.hands[0].length - 1) / 2;
                  const fan = index - center;
                  return (
                    <CardButton
                      key={card.id}
                      card={card}
                      disabled={!userCanPlay || !legal}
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
                      onPress={() => setGame((current) => current ? playPracticeCard(current, 0, card.id) : current)}
                    />
                  );
                })}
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
  sectionLabel: { color: '#9bc8ae', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 28, marginBottom: 12 },
  suitGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  suitButton: { alignItems: 'center', backgroundColor: '#f5edda', borderRadius: 13, flexDirection: 'row', flexGrow: 1, minWidth: '45%', padding: 15 },
  suitPressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
  suitMark: { color: '#1b352a', fontSize: 26, fontWeight: '700', marginRight: 11 },
  suitName: { color: '#1b352a', fontSize: 15, fontWeight: '700' },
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
  trumpPill: { alignItems: 'center', backgroundColor: '#102a22', borderColor: '#d8b56d', borderRadius: 12, borderWidth: 1, minWidth: 82, paddingHorizontal: 8, paddingVertical: 5 },
  trumpLabel: { color: '#d8b56d', fontSize: 8, fontWeight: '800', letterSpacing: 1 },
  trumpValue: { color: '#f5edda', fontSize: 12, fontWeight: '700', marginTop: 2 },
  topSeatArea: { alignItems: 'center', justifyContent: 'center', minHeight: 68, paddingVertical: 5 },
  middleRow: { alignItems: 'center', flex: 1, flexDirection: 'row', justifyContent: 'space-between', minHeight: 260 },
  tableCenter: { alignItems: 'center', flex: 1, justifyContent: 'center', minWidth: 0 },
  turnText: { color: '#f5edda', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  trickBoard: { alignItems: 'center', backgroundColor: '#164334', borderColor: '#3b6d55', borderRadius: 32, borderWidth: 1, justifyContent: 'center', marginTop: 8, minHeight: 235, overflow: 'hidden', width: '100%' },
  emptyTable: { color: '#a7c8b3', fontSize: 12 },
  trickCard: { alignItems: 'center', position: 'absolute' },
  playTop: { left: '50%', marginLeft: -25, top: 6 },
  playBottom: { bottom: 6, left: '50%', marginLeft: -25 },
  playLeft: { left: 4, marginTop: -36, top: '50%' },
  playRight: { marginTop: -36, right: 4, top: '50%' },
  tableCard: { height: 70, marginRight: 0, width: 50 },
  trickCount: { color: '#9bc8ae', fontSize: 10, marginTop: 7 },
  seatPanel: { alignItems: 'center', backgroundColor: '#19392e', borderColor: '#315342', borderRadius: 13, borderWidth: 1, flexDirection: 'row', gap: 7, paddingHorizontal: 9, paddingVertical: 7 },
  topSeat: { minWidth: 140 },
  sideSeat: { flexDirection: 'column', gap: 4, paddingHorizontal: 4, paddingVertical: 7, width: 58 },
  bottomSeat: { alignSelf: 'center', minWidth: 150 },
  activeSeat: { borderColor: '#d8b56d' },
  avatar: { alignItems: 'center', backgroundColor: '#527b62', borderColor: '#9bc8ae', borderRadius: 20, borderWidth: 1, height: 36, justifyContent: 'center', width: 36 },
  userAvatar: { backgroundColor: '#926d33', borderColor: '#e6c878' },
  avatarText: { color: '#fff7e3', fontSize: 9, fontWeight: '900' },
  seatDetails: { flexShrink: 1 },
  seatName: { color: '#f5edda', fontSize: 11, fontWeight: '800', maxWidth: 78 },
  seatMeta: { color: '#a8c8b2', fontSize: 9, marginTop: 2 },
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

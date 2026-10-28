import { useMemo, useRef, useState } from "react";
import { Keyboard, LayoutAnimation, Platform, Pressable, RefreshControl, SectionList, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import BottomSheet, { BottomSheetSectionList, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import Constants from "expo-constants";
import {
  formatMiles,
  KIND_LABEL,
  levelOf,
  milesBetween,
  walkMinutes,
  type BedKind,
  type Coords,
  type Shelter,
} from "@safestay/core";
import ShelterMap from "./ShelterMap";
import { BrandMark, Button, Notice, Text } from "./ui";
import { c, lift, radius } from "@/lib/theme";

type Row = { s: Shelter; mi: number | null };

const HAS_MAP = Platform.OS !== "android" || Boolean(Constants.expoConfig?.extra?.androidMaps);
// Peek (mostly map) · half · full list.
const SNAPS = ["22%", "50%", "100%"];
// Inside the sheet the input must be the sheet's own, or the keyboard covers it.
const SearchInput = HAS_MAP ? BottomSheetTextInput : TextInput;

export default function FindView({
  kind,
  shelters,
  me,
  locating,
  refreshing,
  notice,
  offline,
  test,
  onTestOff,
  onChangeKind,
  onLocate,
  onRefresh,
  onDismissNotice,
}: {
  kind: BedKind;
  shelters: Shelter[];
  me: Coords | null;
  locating: boolean;
  refreshing: boolean;
  notice: string | null;
  offline: boolean;
  test: boolean;
  onTestOff: () => void;
  onChangeKind: () => void;
  onLocate: () => void;
  onRefresh: () => void;
  onDismissNotice: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const sheet = useRef<BottomSheet>(null);
  // Map framing keeps pins above the resting (half) sheet.
  const sheetTop = useWindowDimensions().height * 0.5;

  const rows = useMemo(() => {
    const withDist: Row[] = shelters.map((s) => ({ s, mi: me ? milesBetween(me, s) : null }));
    // Somewhere you can actually sleep outranks somewhere merely close.
    withDist.sort((a, b) => {
      const av = (x: Row) => (x.s.available > 0 ? 0 : 1);
      if (av(a) !== av(b)) return av(a) - av(b);
      if (a.mi != null && b.mi != null) return a.mi - b.mi;
      return b.s.available - a.s.available;
    });
    return withDist;
  }, [shelters, me]);

  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter(({ s }) => `${s.name} ${s.address}`.toLowerCase().includes(needle)) : rows;
  const open = shown.filter((r) => r.s.available > 0);
  const closed = shown.filter((r) => r.s.available <= 0);
  const sections = [
    { title: `Has room tonight${me && open.length > 1 ? " — closest first" : ""}`, data: open, empty: open.length === 0 },
    ...(closed.length ? [{ title: "Full or closed tonight", data: closed, empty: false }] : []),
  ];

  const pick = (s: Shelter, mi: number | null) =>
    router.push({
      pathname: "/shelter/[id]",
      params: { id: s.id, kind: s.kind, mi: mi == null ? "" : String(mi), lat: me?.lat ?? "", lng: me?.lng ?? "" },
    });

  function setSearch(on: boolean) {
    if (HAS_MAP) {
      // The keyboard covers half the screen, so searching lifts the sheet all the way up.
      if (on) sheet.current?.snapToIndex(2);
      else {
        Keyboard.dismiss();
        sheet.current?.snapToIndex(1);
      }
    } else LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSearching(on);
  }

  const chips = (
    <View style={[HAS_MAP ? s.mapTop : s.plainTop, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
      <View style={[s.chip, lift]}>
        <BrandMark size={22} />
        <Text maxFontSizeMultiplier={1.2} style={s.chipBrand}>SafeStay</Text>
      </View>
      <Pressable
        testID="change-kind"
        accessibilityRole="button"
        accessibilityLabel={`${KIND_LABEL[kind]}. Change`}
        onPress={onChangeKind}
        style={({ pressed }) => [s.chip, lift, pressed && { opacity: 0.7 }]}
      >
        <Text maxFontSizeMultiplier={1.2} style={s.chipKind}>{KIND_LABEL[kind]}</Text>
        <Text maxFontSizeMultiplier={1.2} style={s.chipChange}>Change</Text>
      </Pressable>
    </View>
  );

  const header = (
    <>
      <View style={s.searchRow}>
        <SearchInput
          maxFontSizeMultiplier={1.6}
          testID="search"
          value={q}
          onChangeText={setQ}
          onFocus={() => setSearch(true)}
          placeholder="Search by shelter name or street"
          placeholderTextColor={c.ink3}
          returnKeyType="search"
          clearButtonMode="while-editing"
          autoCorrect={false}
          style={s.search}
          accessibilityLabel="Search shelters"
        />
        {searching && (
          <Button
            kind="link"
            title="Map"
            onPress={() => {
              setQ("");
              setSearch(false);
            }}
          />
        )}
      </View>
      {!searching && (
        <View style={s.tools}>
          <Button
            kind="link"
            disabled={locating}
            title={locating ? "Finding you…" : me ? "Show where I am" : "Use my location"}
            onPress={() => (me ? setRecenter((n) => n + 1) : onLocate())}
          />
        </View>
      )}
      {offline && (
        <View style={{ marginHorizontal: 16, marginBottom: 6 }}>
          <Notice>Can&apos;t reach SafeStay right now. Check your signal — this list refreshes by itself.</Notice>
        </View>
      )}
      {test && (
        <Pressable testID="test-off" onPress={onTestOff} style={{ marginHorizontal: 16, marginBottom: 6 }}>
          <Notice>Test mode: demo shelters only.  <Text style={{ color: c.ink2, textDecorationLine: "underline" }}>Turn off</Text></Notice>
        </Pressable>
      )}
      {notice && (
        <Pressable onPress={onDismissNotice} style={{ marginHorizontal: 16, marginBottom: 6 }} accessibilityHint="Dismiss">
          <Notice tone="open">{notice}  <Text style={{ color: c.ink2, textDecorationLine: "underline" }}>Close</Text></Notice>
        </Pressable>
      )}
    </>
  );

  const listProps = {
    sections: rows.length && shown.length ? sections : [],
    keyExtractor: (r: Row) => r.s.id,
    keyboardShouldPersistTaps: "handled" as const,
    keyboardDismissMode: "on-drag" as const,
    stickySectionHeadersEnabled: false,
    contentContainerStyle: { paddingHorizontal: 10, paddingBottom: insets.bottom + 20 },
    renderSectionHeader: ({ section }: { section: (typeof sections)[number] }) => (
      <>
        <Text accessibilityRole="header" style={s.heading}>{section.title}</Text>
        {section.empty && (
          <Text style={s.emptyLine}>Nowhere has room right now. Call a shelter — beds sometimes free up.</Text>
        )}
      </>
    ),
    renderItem: ({ item }: { item: Row }) => <ShelterRow row={item} onPress={() => pick(item.s, item.mi)} />,
    ListEmptyComponent: (
      <Text style={s.empty}>
        {refreshing || offline
          ? " "
          : rows.length === 0
            ? !me && !test
              ? "Share your location to see shelters within 10 miles of you."
              : "No shelters within 10 miles for this bed type. Call 211 for help finding a bed."
            : `No shelter matches “${q.trim()}”.`}
      </Text>
    ),
    ListFooterComponent: (
      <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 18 }}>
        <Button kind="link" title="Shelter staff sign in" onPress={() => router.push("/staff")} />
        {!test && <Button testID="test-mode" kind="link" title="⋯" onPress={() => router.push("/test-mode")} />}
      </View>
    ),
  };

  // Without a map there is nothing to drag a sheet over: the list is the screen.
  if (!HAS_MAP)
    return (
      <View style={{ flex: 1, backgroundColor: c.surface }}>
        {!searching && <View style={{ backgroundColor: c.canvas, paddingBottom: 30 }}>{chips}</View>}
        <View style={[s.sheet, searching && { marginTop: 0, paddingTop: insets.top + 6 }]}>
          {header}
          <SectionList
            {...listProps}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.ink3} />}
          />
        </View>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: c.sunk }}>
      <ShelterMap
        shelters={shelters}
        me={me}
        recenter={recenter}
        bottomInset={sheetTop}
        onSelect={(sh) => pick(sh, me ? milesBetween(me, sh) : null)}
      />
      {chips}
      {/* Drag down to see more map, up to see more of the list. Counts refresh on
          their own, so there is no pull-to-refresh to fight the drag. */}
      <BottomSheet
        ref={sheet}
        index={1}
        snapPoints={SNAPS}
        topInset={insets.top}
        enableDynamicSizing={false}
        keyboardBehavior="extend"
        android_keyboardInputMode="adjustResize"
        onChange={(i) => {
          if (i < 2 && searching) setSearch(false);
        }}
        backgroundStyle={{ backgroundColor: c.surface, borderRadius: radius.sheet }}
        handleIndicatorStyle={{ backgroundColor: c.line2, width: 40 }}
        style={lift}
        // The library makes the whole sheet one element by default, which hides
        // the search box and every shelter row from VoiceOver and TalkBack.
        accessible={false}
      >
        {header}
        <BottomSheetSectionList {...listProps} />
      </BottomSheet>
    </View>
  );
}

function ShelterRow({ row: { s, mi }, onPress }: { row: Row; onPress: () => void }) {
  const lv = levelOf(s.available);
  const box = lv === "full" ? { bg: c.sunk, fg: c.ink2 } : lv === "few" ? { bg: c.fewSoft, fg: c.few } : { bg: c.openSoft, fg: c.open };
  const sub = mi != null ? `${formatMiles(mi)} · ${walkMinutes(mi)} min walk` : s.checkin_time ? `Check-in ${s.checkin_time}` : s.address;
  return (
    <Pressable
      testID={`shelter-${s.name}`}
      accessibilityRole="button"
      accessibilityLabel={`${s.name}. ${lv === "full" ? (s.accepting ? "Full" : "Closed") : `${s.available} beds free`}. ${sub}`}
      onPress={onPress}
      style={({ pressed }) => [s_row.row, pressed && { backgroundColor: c.canvas }]}
    >
      <View style={[s_row.count, { backgroundColor: box.bg }]}>
        {lv === "full" ? (
          <Text style={[s_row.fullText, { color: box.fg }]}>{s.accepting ? "Full" : "Closed"}</Text>
        ) : (
          <>
            <Text maxFontSizeMultiplier={1.3} style={[s_row.num, { color: box.fg }]}>{s.available}</Text>
            <Text maxFontSizeMultiplier={1.3} style={[s_row.unit, { color: box.fg }]}>{s.available === 1 ? "bed free" : "beds free"}</Text>
          </>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s_row.name}>{s.name}</Text>
        <Text style={s_row.sub} numberOfLines={1}>{sub}</Text>
      </View>
      <Text style={s_row.chev}>›</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  mapBox: { height: "44%", backgroundColor: c.sunk },
  plainTop: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12 },
  mapTop: { position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: c.surface },
  chipBrand: { fontSize: 15, fontWeight: "800", color: c.ink, letterSpacing: -0.3 },
  chipKind: { fontSize: 14, fontWeight: "600", color: c.ink },
  chipChange: { fontSize: 14, fontWeight: "600", color: c.brand, textDecorationLine: "underline" },
  sheet: { flex: 1, backgroundColor: c.surface, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, marginTop: -radius.sheet, paddingTop: 14 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 16 },
  search: { flex: 1, height: 48, paddingHorizontal: 16, borderRadius: 12, backgroundColor: c.sunk, borderWidth: 1, borderColor: c.line, fontSize: 16, color: c.ink },
  tools: { flexDirection: "row", paddingHorizontal: 8 },
  heading: { paddingHorizontal: 10, paddingTop: 12, paddingBottom: 4, fontSize: 13, fontWeight: "700", color: c.ink2, textTransform: "uppercase", letterSpacing: 0.5 },
  emptyLine: { fontSize: 14.5, lineHeight: 20, color: c.ink2, paddingHorizontal: 10, paddingVertical: 10 },
  empty: { textAlign: "center", fontSize: 15, color: c.ink2, paddingVertical: 40, paddingHorizontal: 24 },
});

const s_row = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 10, paddingVertical: 11, borderRadius: radius.card },
  count: { width: 70, height: 58, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  num: { fontSize: 23, fontWeight: "800", fontVariant: ["tabular-nums"], lineHeight: 26 },
  unit: { fontSize: 11.5, fontWeight: "600", marginTop: 1 },
  fullText: { fontSize: 15, fontWeight: "700" },
  name: { fontSize: 16.5, fontWeight: "600", color: c.ink, lineHeight: 21 },
  sub: { fontSize: 14, color: c.ink2, marginTop: 2 },
  chev: { fontSize: 24, color: c.ink3, marginLeft: 4 },
});

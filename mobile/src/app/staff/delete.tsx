import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { cleanError, supabase } from "@/lib/supabase";
import { PUSH_KEY } from "@/lib/notify";
import { Button, Notice, Text } from "@/components/ui";
import { c } from "@/lib/theme";

const WORD = "DELETE";

/**
 * Deliberately slow: password plus a typed word. The database checks the
 * password too, so this screen is not the only thing standing in the way.
 */
export default function DeleteAccount() {
  const [password, setPassword] = useState("");
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = password.length > 0 && word.trim().toUpperCase() === WORD;

  async function remove() {
    setBusy(true);
    setError(null);
    // No unregister first: deleting the user cascades to its push tokens, and a
    // wrong password must not quietly switch off this person's notifications.
    const { error: err } = await supabase.rpc("delete_my_account", { p_password: password });
    if (err) {
      setBusy(false);
      return setError(cleanError(err.message));
    }
    localStorage.removeItem(PUSH_KEY);
    await supabase.auth.signOut();
    router.dismissAll();
    router.replace("/");
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={s.h1}>Delete your account</Text>
        <Text style={s.lede}>
          Your login is removed for good and can&apos;t be brought back. If you are the only staff
          login for your shelter, it comes off the map and people can no longer hold beds there.
        </Text>

        <View style={{ gap: 16, marginTop: 24 }}>
          <View>
            <Text style={s.label}>Your password</Text>
            <TextInput
              testID="delete-password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              maxFontSizeMultiplier={1.6}
              style={s.input}
            />
          </View>
          <View>
            <Text style={s.label}>Type {WORD} to confirm</Text>
            <TextInput
              testID="delete-word"
              value={word}
              onChangeText={setWord}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              maxFontSizeMultiplier={1.6}
              style={s.input}
            />
          </View>
          {error && <Notice>{error}</Notice>}
          <Button
            testID="delete-confirm"
            kind="danger"
            title="Delete my account"
            disabled={!ready}
            busy={busy}
            onPress={remove}
          />
          <Button kind="link" title="Keep my account" onPress={() => router.back()} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40 },
  h1: { fontSize: 28, fontWeight: "800", color: c.ink, letterSpacing: -0.4 },
  lede: { fontSize: 15.5, lineHeight: 22, color: c.ink2, marginTop: 8 },
  label: { fontSize: 13.5, fontWeight: "600", color: c.ink2, marginBottom: 6 },
  input: { height: 52, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, fontSize: 17, color: c.ink },
});

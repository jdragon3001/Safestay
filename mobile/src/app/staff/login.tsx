import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { supabase, WEB_URL } from "@/lib/supabase";
import { Button, Notice, Text } from "@/components/ui";
import { c } from "@/lib/theme";

/** Sign in only. Listing a new shelter happens on the website, where approval lives too. */
export default function StaffLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) return setError(err.message);
    router.replace("/staff");
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={s.h1}>Sign in</Text>
        <Text style={s.lede}>Update your beds and see who&apos;s on the way.</Text>

        <View style={{ gap: 14, marginTop: 26 }}>
          <View>
            <Text style={s.label}>Email</Text>
            <TextInput
            maxFontSizeMultiplier={1.6}
              testID="email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="username"
              returnKeyType="next"
              style={s.input}
            />
          </View>
          <View>
            <Text style={s.label}>Password</Text>
            <TextInput
            maxFontSizeMultiplier={1.6}
              testID="password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={signIn}
              style={s.input}
            />
          </View>
          {error && <Notice>{error}</Notice>}
          <Button testID="sign-in" title="Sign in" busy={busy} disabled={!email || !password} onPress={signIn} />
        </View>

        <View style={s.join}>
          <Text style={s.joinText}>New to SafeStay?</Text>
          <Button
            kind="link"
            title="List your shelter on the website"
            onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/admin/join`)}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40 },
  h1: { fontSize: 30, fontWeight: "800", color: c.ink, letterSpacing: -0.5 },
  lede: { fontSize: 16, lineHeight: 23, color: c.ink2, marginTop: 6 },
  label: { fontSize: 13.5, fontWeight: "600", color: c.ink2, marginBottom: 6 },
  input: { height: 52, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, fontSize: 17, color: c.ink },
  join: { marginTop: 36, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line2, alignItems: "center" },
  joinText: { fontSize: 14.5, color: c.ink2 },
});

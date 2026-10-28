import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { setTestMode, TEST_PASSWORD } from "@safestay/core";
import { Button, Notice, Text } from "@/components/ui";
import { c } from "@/lib/theme";

/** For the owner: demo shelters from anywhere. The password only stops accidental taps. */
export default function TestMode() {
  const [pw, setPw] = useState("");
  const [wrong, setWrong] = useState(false);
  const submit = () => {
    if (pw !== TEST_PASSWORD) return setWrong(true);
    setTestMode(true);
    router.back();
  };
  return (
    <View style={st.wrap}>
      <Text accessibilityRole="header" style={st.title}>Test mode</Text>
      <Text style={st.sub}>Shows only the demo shelters, from anywhere.</Text>
      {wrong && <View style={{ marginTop: 14 }}><Notice>Wrong password.</Notice></View>}
      <TextInput
        testID="test-password"
        value={pw}
        onChangeText={(t) => {
          setPw(t);
          setWrong(false);
        }}
        secureTextEntry
        autoFocus
        autoCapitalize="none"
        autoComplete="off"
        textContentType="none"
        returnKeyType="go"
        onSubmitEditing={submit}
        placeholder="Password"
        placeholderTextColor={c.ink3}
        style={st.input}
        accessibilityLabel="Test mode password"
      />
      <Button testID="test-on" title="Turn on" disabled={!pw} onPress={submit} style={{ marginTop: 12 }} />
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 34, backgroundColor: c.surface },
  title: { fontSize: 22, fontWeight: "700", color: c.ink },
  sub: { fontSize: 14.5, color: c.ink2, marginTop: 4 },
  input: { height: 52, marginTop: 16, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.sunk, borderWidth: 1, borderColor: c.line, fontSize: 17, color: c.ink },
});

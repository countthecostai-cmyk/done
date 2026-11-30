import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { requestPhotoUrls } from "@/lib/request-photos";

/** The photos a Customer attached when posting (request-photos bucket, 0020). */
export function RequestPhotos({ paths }: { paths?: string[] }) {
  const [urls, setUrls] = useState<string[]>([]);
  const key = (paths ?? []).join("|");
  useEffect(() => {
    let live = true;
    requestPhotoUrls(key ? key.split("|") : []).then((u) => live && setUrls(u));
    return () => {
      live = false;
    };
  }, [key]);
  if (urls.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {urls.map((u, i) => (
        <Pressable key={u} onPress={() => Linking.openURL(u)} accessibilityLabel={`Photo ${i + 1}`}>
          <Image source={{ uri: u }} style={{ width: 88, height: 88, borderRadius: 10 }} contentFit="cover" />
        </Pressable>
      ))}
    </View>
  );
}

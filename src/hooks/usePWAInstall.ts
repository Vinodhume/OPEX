import { useCallback, useEffect, useState } from "react";
import { api } from "../api";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type DevicePlatform = "android" | "ios" | "desktop";

export function detectDevicePlatform(): DevicePlatform {
  if (typeof window === "undefined") return "desktop";
  const ua = window.navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  return "desktop";
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState<DevicePlatform>("desktop");

  useEffect(() => {
    const detected = detectDevicePlatform();
    setPlatform(detected);

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      api.recordInstallEvent(detected === "android" ? "pwa_android" : "pwa_desktop", "appinstalled").catch(() => {});
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const installPWA = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    platform,
    isIOS: platform === "ios",
    isAndroid: platform === "android",
    installPWA,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return isOnline;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePushNotifications(publicKey?: string, pushEnabled = true) {
  const supported =
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window;

  const [permission, setPermission] = useState<NotificationPermission>(
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "default"
  );
  const [endpoint, setEndpoint] = useState<string>("");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [promoOptOut, setPromoOptOut] = useState(false);
  const [busy, setBusy] = useState(false);

  const syncStatus = useCallback(async () => {
    if (!supported) return;
    setPermission(Notification.permission);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const ep = sub?.endpoint ?? "";
      setEndpoint(ep);
      const status = await api.getPushStatus(ep);
      setIsSubscribed(Boolean(sub && status.subscribed));
      setPromoOptOut(Boolean(status.promoOptOut));
    } catch {
      // ignore if SW not yet ready
    }
  }, [supported]);

  useEffect(() => {
    syncStatus();
  }, [syncStatus]);

  const subscribe = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!supported) {
      return { ok: false, message: "Browser push notifications are not supported in this context." };
    }
    if (!pushEnabled) {
      return { ok: false, message: "Store notifications are currently paused by the developer." };
    }
    if (!publicKey) {
      return { ok: false, message: "Push notification key not ready yet." };
    }

    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        return {
          ok: false,
          message:
            result === "denied"
              ? "Notifications are blocked in browser settings."
              : "Notification permission was dismissed.",
        };
      }

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const json = sub.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        return { ok: false, message: "Browser did not return push encryption keys." };
      }

      await api.subscribePush({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
        deviceType: detectDevicePlatform(),
        promoOptOut: false,
      });

      setEndpoint(json.endpoint);
      setIsSubscribed(true);
      setPromoOptOut(false);
      return { ok: true, message: "Store push notifications enabled on this device." };
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    } finally {
      setBusy(false);
    }
  }, [supported, pushEnabled, publicKey]);

  const togglePromoOptOut = useCallback(
    async (nextOptOut: boolean): Promise<{ ok: boolean; message: string }> => {
      setBusy(true);
      try {
        await api.updatePushPreferences(nextOptOut, endpoint);
        setPromoOptOut(nextOptOut);
        return {
          ok: true,
          message: nextOptOut
            ? "Promotional notifications paused."
            : "Promotional offer alerts enabled.",
        };
      } catch (err) {
        return { ok: false, message: (err as Error).message };
      } finally {
        setBusy(false);
      }
    },
    [endpoint]
  );

  return {
    supported,
    permission,
    isSubscribed,
    promoOptOut,
    busy,
    subscribe,
    togglePromoOptOut,
    refresh: syncStatus,
  };
}

import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ChevronLeft, Bell, Lock, Eye, Globe, Mail, Flag, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/AuthContext";
import { useTranslation } from "react-i18next";
import {
  isConvexBackend,
  fetchTopicAlerts,
  markTopicAlertRead,
  markAllTopicAlertsRead,
  fetchNewsletterSub,
  setNewsletterSub,
  fetchLatestDigest,
  submitRatingDispute,
  fetchMyDisputes,
} from "@/services/aggregation";

const BIAS_OPTS = [
  "far-left",
  "left",
  "center-left",
  "center",
  "center-right",
  "right",
  "far-right",
] as const;

const Settings = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { currentUser: user } = useAuth();
  const { t, i18n } = useTranslation();

  const [settings, setSettings] = useState({
    theme: localStorage.getItem("theme") || "system",
    notifications: localStorage.getItem("notifications") === "true",
    emailNotifications: localStorage.getItem("emailNotifications") === "true",
    privateProfile: localStorage.getItem("privateProfile") === "true",
    dataCollection: localStorage.getItem("dataCollection") === "true",
    language: localStorage.getItem("language") || "en",
  });

  const [hasChanges, setHasChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [alerts, setAlerts] = useState<
    {
      id: string;
      topic: string;
      storySlug: string;
      storyTitle: string;
      createdAt: number;
      readAt: string | null;
    }[]
  >([]);
  const [unread, setUnread] = useState(0);
  const [nlEnabled, setNlEnabled] = useState(false);
  const [nlEmail, setNlEmail] = useState("");
  const [digestWeek, setDigestWeek] = useState<string | null>(null);

  const [disputeDomain, setDisputeDomain] = useState("");
  const [disputeBias, setDisputeBias] = useState("");
  const [disputeNote, setDisputeNote] = useState("");
  const [myDisputes, setMyDisputes] = useState<
    { id: string; outletDomain: string; status: string; note: string; createdAt: number }[]
  >([]);

  const loadServer = useCallback(async () => {
    if (!isConvexBackend() || !user) return;
    try {
      const [a, sub, dig, d] = await Promise.all([
        fetchTopicAlerts(30),
        fetchNewsletterSub(),
        fetchLatestDigest(),
        fetchMyDisputes(),
      ]);
      setAlerts(a.alerts as typeof alerts);
      setUnread(a.unread ?? 0);
      setNlEnabled(sub.enabled);
      setNlEmail(sub.email ?? user.email ?? "");
      setDigestWeek(dig.digest?.weekKey ?? null);
      setMyDisputes(
        (d.disputes ?? []).map(
          (x: {
            id: string;
            outletDomain: string;
            status: string;
            note: string;
            createdAt: number;
          }) => x,
        ),
      );
    } catch {
      /* ignore offline */
    }
  }, [user]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const lang = localStorage.getItem("language");
    if (lang) i18n.changeLanguage(lang);
  }, [i18n]);

  useEffect(() => {
    void loadServer();
  }, [loadServer]);

  const handleSettingChange = (key: string, value: string | boolean) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
    if (key === "language" && typeof value === "string") i18n.changeLanguage(value);
  };

  const handleSave = async () => {
    setIsLoading(true);
    try {
      localStorage.setItem("theme", settings.theme);
      localStorage.setItem("notifications", String(settings.notifications));
      localStorage.setItem("emailNotifications", String(settings.emailNotifications));
      localStorage.setItem("privateProfile", String(settings.privateProfile));
      localStorage.setItem("dataCollection", String(settings.dataCollection));
      localStorage.setItem("language", settings.language);
      toast({
        title: "Settings saved",
        description: "Your preferences have been updated successfully.",
      });
      setHasChanges(false);
    } catch {
      toast({
        title: "Error saving settings",
        description: "Failed to save your preferences. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setSettings({
      theme: localStorage.getItem("theme") || "system",
      notifications: localStorage.getItem("notifications") === "true",
      emailNotifications: localStorage.getItem("emailNotifications") === "true",
      privateProfile: localStorage.getItem("privateProfile") === "true",
      dataCollection: localStorage.getItem("dataCollection") === "true",
      language: localStorage.getItem("language") || "en",
    });
    setHasChanges(false);
  };

  const saveNewsletter = async (enabled: boolean) => {
    if (!user) return;
    try {
      await setNewsletterSub(enabled, nlEmail || undefined);
      setNlEnabled(enabled);
      toast({
        title: enabled ? "Subscribed" : "Unsubscribed",
        description: enabled
          ? "Weekly blindspot digest enabled (email if RESEND_API_KEY is set on Convex)."
          : "Newsletter off.",
      });
    } catch (e) {
      toast({
        title: "Newsletter error",
        description: e instanceof Error ? e.message : "Failed",
        variant: "destructive",
      });
    }
  };

  const submitDispute = async () => {
    if (!user) return;
    try {
      await submitRatingDispute({
        outletDomain: disputeDomain,
        proposedBias: disputeBias || undefined,
        note: disputeNote,
      });
      setDisputeDomain("");
      setDisputeBias("");
      setDisputeNote("");
      toast({ title: "Dispute submitted", description: "We’ll review the rating update." });
      void loadServer();
    } catch (e) {
      toast({
        title: "Could not submit",
        description: e instanceof Error ? e.message : "Failed",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(-1)}
            className="rounded-full"
            disabled={isLoading}
          >
            <ChevronLeft className="h-6 w-6" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{t("settings.title")}</h1>
            <p className="text-muted-foreground">Manage your preferences and account settings</p>
          </div>
        </div>

        <div className="space-y-6">
          <Card className={isLoading ? "opacity-50 pointer-events-none" : ""}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="h-5 w-5" />
                {t("settings.appearance")}
              </CardTitle>
              <CardDescription>Customize how Facets looks to you</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <label className="text-sm font-medium">{t("settings.theme")}</label>
                <div className="flex gap-3">
                  {[
                    { value: "light", label: "Light" },
                    { value: "dark", label: "Dark" },
                    { value: "system", label: "System" },
                  ].map((option) => (
                    <Button
                      key={option.value}
                      variant={settings.theme === option.value ? "default" : "outline"}
                      onClick={() => handleSettingChange("theme", option.value)}
                      className="flex-1"
                      disabled={isLoading}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {user && isConvexBackend() && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" />
                  Topic alerts {unread > 0 ? `(${unread} unread)` : ""}
                </CardTitle>
                <CardDescription>
                  When a followed topic matches a new story. Follow topics on{" "}
                  <Link className="underline" to="/following">
                    Following
                  </Link>
                  .
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {alerts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No alerts yet.</p>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => markAllTopicAlertsRead().then(loadServer)}
                    >
                      Mark all read
                    </Button>
                    <ul className="space-y-2 text-sm">
                      {alerts.map((a) => (
                        <li key={a.id} className={a.readAt ? "opacity-60" : ""}>
                          <Link
                            className="underline font-medium"
                            to={`/story/${a.storySlug}`}
                            onClick={() => markTopicAlertRead(a.id).then(loadServer)}
                          >
                            {a.storyTitle}
                          </Link>
                          <span className="text-muted-foreground"> · topic “{a.topic}”</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {user && isConvexBackend() && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-5 w-5" />
                  Blindspot newsletter
                </CardTitle>
                <CardDescription>
                  Weekly digest of left/right blindspots. Emails only if Resend is configured on
                  Convex.
                  {digestWeek ? ` Latest stored: ${digestWeek}.` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  type="email"
                  placeholder="Email"
                  value={nlEmail}
                  onChange={(e) => setNlEmail(e.target.value)}
                />
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Subscribe</p>
                  <Switch checked={nlEnabled} onCheckedChange={(v) => void saveNewsletter(v)} />
                </div>
              </CardContent>
            </Card>
          )}

          {user && isConvexBackend() && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Flag className="h-5 w-5" />
                  Dispute outlet rating
                </CardTitle>
                <CardDescription>
                  Propose a bias/factuality correction. See{" "}
                  <Link className="underline" to="/methodology">
                    methodology
                  </Link>
                  .
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  placeholder="Outlet domain (e.g. thehindu.com)"
                  value={disputeDomain}
                  onChange={(e) => setDisputeDomain(e.target.value)}
                />
                <select
                  className="w-full px-3 py-2 border rounded-md bg-background text-sm"
                  value={disputeBias}
                  onChange={(e) => setDisputeBias(e.target.value)}
                >
                  <option value="">Proposed bias (optional)</option>
                  {BIAS_OPTS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <Textarea
                  placeholder="Why should this change? (min 8 chars)"
                  value={disputeNote}
                  onChange={(e) => setDisputeNote(e.target.value)}
                  rows={3}
                />
                <Button
                  onClick={() => void submitDispute()}
                  disabled={!disputeDomain || disputeNote.trim().length < 8}
                >
                  Submit dispute
                </Button>
                {myDisputes.length > 0 && (
                  <ul className="text-xs text-muted-foreground space-y-1 pt-2">
                    {myDisputes.slice(0, 5).map((d) => (
                      <li key={d.id}>
                        {d.outletDomain} · {d.status}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}

          <Card className={isLoading ? "opacity-50 pointer-events-none" : ""}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5" />
                {t("settings.notifications")}
              </CardTitle>
              <CardDescription>Control how you receive updates</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Push Notifications</p>
                  <p className="text-sm text-muted-foreground">
                    Receive notifications about verification updates
                  </p>
                </div>
                <Switch
                  checked={settings.notifications}
                  onCheckedChange={(value) => handleSettingChange("notifications", value)}
                  disabled={isLoading}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Email Notifications</p>
                  <p className="text-sm text-muted-foreground">
                    Get email updates on your fact-checks
                  </p>
                </div>
                <Switch
                  checked={settings.emailNotifications}
                  onCheckedChange={(value) => handleSettingChange("emailNotifications", value)}
                  disabled={isLoading}
                />
              </div>
            </CardContent>
          </Card>

          <Card className={isLoading ? "opacity-50 pointer-events-none" : ""}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Globe className="h-5 w-5" />
                {t("settings.language")}
              </CardTitle>
              <CardDescription>Choose your preferred language</CardDescription>
            </CardHeader>
            <CardContent>
              <select
                value={settings.language}
                onChange={(e) => handleSettingChange("language", e.target.value)}
                className="w-full px-3 py-2 border rounded-md bg-background"
                disabled={isLoading}
              >
                <option value="en">English</option>
                <option value="hi">Hindi (हिंदी)</option>
                <option value="mr">Marathi (मराठी)</option>
              </select>
            </CardContent>
          </Card>

          <Card className={isLoading ? "opacity-50 pointer-events-none" : ""}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="h-5 w-5" />
                {t("settings.privacy")}
              </CardTitle>
              <CardDescription>Manage your privacy preferences</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Private Profile</p>
                  <p className="text-sm text-muted-foreground">
                    Make your verification history private
                  </p>
                </div>
                <Switch
                  checked={settings.privateProfile}
                  onCheckedChange={(value) => handleSettingChange("privateProfile", value)}
                  disabled={isLoading}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Data Collection</p>
                  <p className="text-sm text-muted-foreground">
                    Allow us to collect usage data for improvements
                  </p>
                </div>
                <Switch
                  checked={settings.dataCollection}
                  onCheckedChange={(value) => handleSettingChange("dataCollection", value)}
                  disabled={isLoading}
                />
              </div>
            </CardContent>
          </Card>

          {user && (
            <Card className={isLoading ? "opacity-50 pointer-events-none" : ""}>
              <CardHeader>
                <CardTitle>{t("settings.account")}</CardTitle>
                <CardDescription>Your current account details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Email</p>
                  <p className="text-base">{user.email || "Not available"}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">User ID</p>
                  <p className="text-base font-mono text-sm">{user.id || "Not available"}</p>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex gap-4 pt-4">
            <Button onClick={handleSave} disabled={!hasChanges || isLoading} className="flex-1">
              {isLoading ? "Saving..." : "Save Changes"}
            </Button>
            <Button
              variant="outline"
              onClick={handleReset}
              disabled={!hasChanges || isLoading}
              className="flex-1"
            >
              Reset
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;

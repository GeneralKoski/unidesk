"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { App, Button, Drawer, Grid, Layout, Menu, Spin, Typography } from "antd";
import {
  BookOutlined,
  CalendarOutlined,
  DashboardOutlined,
  LogoutOutlined,
  ReadOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  CHIAVE_UTENTE,
  leggiUtente,
  scriviUtente,
  svuota,
  type Utente,
} from "@/lib/cache";
import { scaricaTutto } from "@/lib/scaricaTutto";
import LoginForm from "./LoginForm";

const { Content, Sider } = Layout;

const ITEMS = [
  {
    key: "esse3",
    icon: <ReadOutlined />,
    label: "Esse3",
    children: [
      {
        key: "/",
        icon: <DashboardOutlined />,
        label: <Link href="/">Dashboard</Link>,
      },
      {
        key: "/esami",
        icon: <CalendarOutlined />,
        label: <Link href="/esami">Esami</Link>,
      },
    ],
  },
  {
    key: "/corsi",
    icon: <BookOutlined />,
    label: <Link href="/corsi">Elly</Link>,
  },
];

const NAV_ITEMS = [
  { key: "/", icon: <DashboardOutlined />, label: "Home" },
  { key: "/esami", icon: <CalendarOutlined />, label: "Esami" },
  { key: "/corsi", icon: <BookOutlined />, label: "Corsi" },
];

const SIDER_WIDTH = 200;

type Auth = "loading" | Utente | null;

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.lg;
  const [auth, setAuth] = useState<Auth>("loading");
  const [accountOpen, setAccountOpen] = useState(false);
  const [logoutFallito, setLogoutFallito] = useState(false);

  // Chi era già dentro rivede subito l'app; la sessione si verifica intanto.
  useEffect(() => {
    const noto = leggiUtente();
    if (noto) setAuth(noto);
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (!d.authenticated) {
          svuota();
          setAuth(null);
          return;
        }
        const utente: Utente = { user: d.user, matricola: d.matricola ?? null };
        if (noto?.user !== utente.user) svuota();
        scriviUtente(utente);
        setAuth(utente);
      })
      .catch(() => {
        if (!noto) setAuth(null);
      });
  }, []);

  // Sessione scaduta (401 da una API): torna al login.
  useEffect(() => {
    const onUnauthorized = () => {
      svuota();
      setAuth(null);
    };
    window.addEventListener("unidesk:unauthorized", onUnauthorized);
    return () => window.removeEventListener("unidesk:unauthorized", onUnauthorized);
  }, []);

  // Uscita o cambio utente fatti in un'altra scheda.
  const user = auth === "loading" ? undefined : auth?.user;
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== CHIAVE_UTENTE) return;
      const altro = leggiUtente();
      if (!altro) setAuth(null);
      else if (altro.user !== user) window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [user]);

  // Da loggati si scarica tutto in sottofondo; poi, all'apertura, tornando
  // sull'app e ogni 5 minuti, solo quello che è scaduto.
  useEffect(() => {
    if (!user) return;
    scaricaTutto();
    const timer = setInterval(scaricaTutto, 5 * 60_000);
    document.addEventListener("visibilitychange", scaricaTutto);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", scaricaTutto);
    };
  }, [user]);

  // I dati salvati si cancellano subito, anche se poi il server non risponde.
  const logout = async (utente: Utente) => {
    setLogoutFallito(false);
    svuota();
    const ok = await fetch("/api/auth/logout", { method: "POST" })
      .then((r) => r.ok)
      .catch(() => false);
    if (!ok) {
      // La sessione è ancora aperta: si resta dentro e lo si dice.
      scriviUtente(utente);
      setLogoutFallito(true);
      return;
    }
    setAccountOpen(false);
    setAuth(null);
  };

  const selected = useMemo(() => {
    if (pathname.startsWith("/esami")) return "/esami";
    if (pathname.startsWith("/corsi")) return "/corsi";
    return "/";
  }, [pathname]);

  const brand = (
    <div style={{ padding: 16, display: "flex", alignItems: "center", gap: 8 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/unipr.svg" alt="" width={26} height={26} />
      <Typography.Title level={4} style={{ margin: 0 }}>
        Unidesk
      </Typography.Title>
    </div>
  );

  const menu = (
    <Menu
      mode="inline"
      selectedKeys={[selected]}
      defaultOpenKeys={["esse3"]}
      items={ITEMS}
    />
  );

  if (auth === "loading") {
    return (
      <Spin size="large" style={{ display: "block", marginTop: "20vh" }} />
    );
  }
  if (auth === null) {
    return (
      <LoginForm
        onSuccess={(data) => {
          svuota();
          scriviUtente(data);
          setAuth(data);
        }}
      />
    );
  }

  const account = (
    <div className="u-account">
      <div className="u-account-user">{auth.user}</div>
      {auth.matricola && (
        <Typography.Text type="secondary">Matricola {auth.matricola}</Typography.Text>
      )}
      <Button icon={<LogoutOutlined />} onClick={() => logout(auth)} block>
        Esci
      </Button>
      {logoutFallito && (
        <Typography.Text type="danger" role="alert" style={{ marginTop: 8 }}>
          Uscita non riuscita: controlla la connessione e riprova. I dati salvati
          sono stati cancellati.
        </Typography.Text>
      )}
    </div>
  );

  return (
    <Layout className="u-shell" style={{ minHeight: "100vh" }}>
      {!isMobile && (
        <Sider
          theme="light"
          width={SIDER_WIDTH}
          style={{
            position: "fixed",
            insetBlock: 0,
            insetInlineStart: 0,
            height: "100vh",
            overflow: "auto",
          }}
        >
          <div className="u-sider">
            {brand}
            {menu}
            {account}
          </div>
        </Sider>
      )}

      <Layout
        style={{
          marginInlineStart: isMobile ? 0 : SIDER_WIDTH,
          transition: "margin-inline-start 0.2s",
        }}
      >
        <Content className="u-content" style={{ margin: isMobile ? undefined : 24 }}>
          <App key={auth.user}>{children}</App>
        </Content>
      </Layout>

      {isMobile && (
        <nav className="u-nav" aria-label="Navigazione principale">
          <div className="u-nav-bar">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.key}
                href={item.key}
                className="u-nav-item"
                aria-current={selected === item.key ? "page" : undefined}
              >
                {item.icon}
                {item.label}
              </Link>
            ))}
            <button type="button" className="u-nav-item" onClick={() => setAccountOpen(true)}>
              <UserOutlined />
              Profilo
            </button>
          </div>
        </nav>
      )}

      <Drawer
        title="Profilo"
        placement="bottom"
        height="auto"
        open={isMobile && accountOpen}
        onClose={() => setAccountOpen(false)}
      >
        {account}
      </Drawer>
    </Layout>
  );
}

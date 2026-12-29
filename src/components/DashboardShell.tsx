"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Home,
  LayoutGrid,
  Radio,
  Shield,
  SlidersHorizontal,
} from "lucide-react";
import {
  buildDaySeries,
  buildSevenDaySummary,
  DEFAULT_THRESHOLDS,
  INITIAL_ALERT_EVENTS,
  SCENARIO_PRESETS,
  STATION_INFO,
} from "@/lib/mockTelemetry";
import {
  AlertEvent,
  NavTab,
  ScenarioId,
  ThresholdConfig,
  UserRole,
  WarningClass,
} from "@/lib/types";
import { WaterLevelChart } from "./WaterLevelChart";
import { SevenDayChart } from "./SevenDayChart";
import { StationPowerCard } from "./StationPowerCard";
import { TodaySummaryCard } from "./TodaySummaryCard";
import { AlertLogsView } from "./AlertLogsView";
import { ThresholdRulesView } from "./ThresholdRulesView";
import { LoginPreviewModal } from "./LoginPreviewModal";

const ROLE_LABELS: Record<UserRole, string> = {
  official: "Official",
  bpso: "BPSO",
  cdrrmo: "CDRRMO",
  admin: "Admin",
};

const PILL_DOT_COLOR: Record<WarningClass, string> = {
  Normal: "#4f845b",
  Yellow: "#c89428",
  Orange: "#d16d2f",
  Red: "#c24136",
  OUT_OF_RANGE_HIGH: "#c24136",
};

export function DashboardShell() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("normal");
  const [day, setDay] = useState<"today" | "yesterday">("today");
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>("official");
  const [thresholds, setThresholds] = useState<ThresholdConfig>(DEFAULT_THRESHOLDS);
  const [alerts, setAlerts] = useState<AlertEvent[]>(INITIAL_ALERT_EVENTS);
  const [liveJitter, setLiveJitter] = useState(0);
  const [clockLabel, setClockLabel] = useState("Sunday 27 December · 9:45 pm");

  // Hydration-safe client clock + subtle 5-second ultrasonic sample jitter
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const formatted = now.toLocaleDateString("en-US", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      const timeStr = now
        .toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
        .toLowerCase();
      setClockLabel(`${formatted} · ${timeStr}`);
    };
    updateClock();
    const clockTimer = setInterval(updateClock, 30_000);
    const sampleTimer = setInterval(() => {
      setLiveJitter((prev) => (prev === 0 ? 0.01 : prev === 0.01 ? -0.01 : 0));
    }, 5_000);
    return () => {
      clearInterval(clockTimer);
      clearInterval(sampleTimer);
    };
  }, []);

  const baseScenario = SCENARIO_PRESETS[scenarioId];
  const activeScenario = useMemo(() => {
    if (baseScenario.isOffline || baseScenario.id === "blind_zone") {
      return baseScenario;
    }
    const wl = Number((baseScenario.currentWlM + liveJitter).toFixed(2));
    return {
      ...baseScenario,
      currentWlM: wl,
      rawDistanceCm: Number(((STATION_INFO.sensorHeightM - wl) * 100).toFixed(1)),
    };
  }, [baseScenario, liveJitter]);

  const { readings, nowSlot } = useMemo(
    () => buildDaySeries(day, activeScenario, thresholds),
    [day, activeScenario, thresholds]
  );

  const sevenDays = useMemo(
    () => buildSevenDaySummary(activeScenario),
    [activeScenario]
  );

  const peakTodayM = useMemo(() => {
    if (readings.length === 0) return activeScenario.currentWlM;
    return Math.max(...readings.map((r) => r.waterLevelM), activeScenario.currentWlM);
  }, [readings, activeScenario.currentWlM]);

  const lastPacketLabel =
    readings[readings.length - 1]?.timeLabel ?? "9:45 pm";

  const lteQuality =
    activeScenario.rssiDbm >= -95
      ? { text: "Good", color: "#4f845b" }
      : activeScenario.rssiDbm >= -104
      ? { text: "Fair", color: "#c89428" }
      : { text: "Weak", color: "#c24136" };

  const handleAcknowledge = (alertId: number) => {
    setAlerts((prev) =>
      prev.map((a) =>
        a.alertId === alertId
          ? {
              ...a,
              acknowledgedAt: "Just now",
              acknowledgedBy: `${ROLE_LABELS[userRole]} (Casisang)`,
            }
          : a
      )
    );
  };

  return (
    <div className="min-h-screen px-4 py-5 sm:px-7 sm:py-7 max-w-[1380px] mx-auto">
      {/* Top Header Bar matching inspo */}
      <header className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h1 className="text-[28px] sm:text-[31px] font-semibold tracking-tight text-[#1e1e1c] leading-tight">
            Mamala Bridge
          </h1>
          <p className="text-[13.5px] text-[#6f6d66] mt-0.5">
            {clockLabel} · Brgy. Casisang, Malaybalay City
          </p>
        </div>

        {/* Right Header Pills */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Pill 1: Now · Warning Class */}
          <div className="glass-pill rounded-full px-3.5 py-2 text-[13px] flex items-center gap-1.5 tabular-nums">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: PILL_DOT_COLOR[activeScenario.warningClass] }}
            />
            <span className="text-[#6f6d66]">Now ·</span>
            <strong className="font-semibold text-[#1e1e1c]">
              {activeScenario.warningClass === "OUT_OF_RANGE_HIGH"
                ? "Red Latch"
                : activeScenario.warningClass}
            </strong>
          </div>

          {/* Status Pill 2: Smart LTE Signal */}
          <div className="glass-pill rounded-full px-3.5 py-2 text-[13px] flex items-center gap-1.5 tabular-nums">
            <span className="text-[#6f6d66]">Smart LTE ·</span>
            <span className="font-semibold" style={{ color: lteQuality.color }}>
              {lteQuality.text}
            </span>
            <span className="text-[#1e1e1c] font-medium">
              · {activeScenario.rssiDbm} dBm
            </span>
          </div>

          {/* Demo Scenario Selector Pill */}
          <div className="glass-pill rounded-full px-3 py-1.5 flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#6f6d66]" />
            <select
              aria-label="Select demo scenario"
              value={scenarioId}
              onChange={(e) => setScenarioId(e.target.value as ScenarioId)}
              className="bg-transparent text-[13px] font-medium text-[#1e1e1c] outline-none cursor-pointer pr-1"
            >
              {Object.values(SCENARIO_PRESETS).map((preset) => (
                <option key={preset.id} value={preset.id}>
                  Demo: {preset.label}
                </option>
              ))}
            </select>
          </div>

          {/* Home Pill */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("overview");
              setMenuOpen(false);
            }}
            className={`glass-pill rounded-full px-3.5 py-2 text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === "overview"
                ? "text-[#1e1e1c] ring-1 ring-[#1e1e1c]/15"
                : "text-[#5c5952] hover:text-[#1e1e1c]"
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            Home
          </button>

          {/* Menu Dropdown Pill */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className={`glass-pill rounded-full px-3.5 py-2 text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab !== "overview" || menuOpen
                  ? "text-[#1e1e1c] ring-1 ring-[#1e1e1c]/15"
                  : "text-[#5c5952] hover:text-[#1e1e1c]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Menu
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#fbfaf6]/96 backdrop-blur-md border border-white shadow-xl p-1.5 z-40">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("overview");
                    setMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-[13px] font-medium text-[#1e1e1c] hover:bg-[#ece8dd]/80 cursor-pointer"
                >
                  Overview Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("logs");
                    setMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-[13px] font-medium text-[#1e1e1c] hover:bg-[#ece8dd]/80 cursor-pointer"
                >
                  Alert &amp; Telemetry Logs
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("rules");
                    setMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-[13px] font-medium text-[#1e1e1c] hover:bg-[#ece8dd]/80 cursor-pointer"
                >
                  Thresholds &amp; Siren Rules
                </button>
                <div className="my-1 border-t border-[#e5e1d7]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setLoginOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-[13px] text-[#5c5952] hover:bg-[#ece8dd]/80 flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#4f845b]" />
                    Role: {ROLE_LABELS[userRole]}
                  </span>
                  <span className="text-[11px] text-[#7c7970]">Switch</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Station Offline (>15 min) Watchdog Banner */}
      {activeScenario.isOffline && (
        <div className="mb-4 rounded-2xl bg-[#c24136]/12 border border-[#c24136]/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#7e221b]">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#c24136] shrink-0" />
            <span>
              <strong>STATION OFFLINE ({activeScenario.silentMinutes} min silent):</strong>{" "}
              Last LTE telemetry received at {lastPacketLabel}. Autonomous 30s local horn siren &amp; LED beacon remain active on site.
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[12px] font-semibold">
            <Radio className="w-3.5 h-3.5" />
            Retrying Smart 4G LTE
          </span>
        </div>
      )}

      {/* Main Content Views */}
      {activeTab === "overview" && (
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left Column (approx 68% -> 8/12 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            <WaterLevelChart
              day={day}
              onDayChange={setDay}
              readings={readings}
              nowSlot={nowSlot}
              thresholds={thresholds}
            />
            <SevenDayChart days={sevenDays} />
          </div>

          {/* Right Column (approx 32% -> 4/12 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <StationPowerCard scenario={activeScenario} readings={readings} />
            <TodaySummaryCard
              scenario={activeScenario}
              thresholds={thresholds}
              peakTodayM={peakTodayM}
              lastPacketLabel={lastPacketLabel}
            />
          </div>
        </main>
      )}

      {activeTab === "logs" && (
        <AlertLogsView
          alerts={alerts}
          readings={readings}
          onAcknowledge={handleAcknowledge}
        />
      )}

      {activeTab === "rules" && (
        <ThresholdRulesView
          thresholds={thresholds}
          userRole={userRole}
          onUpdateThresholds={setThresholds}
          onResetThresholds={() => setThresholds(DEFAULT_THRESHOLDS)}
        />
      )}

      {/* Subtle Footer */}
      <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#7c7970] px-1">
        <span>
          {STATION_INFO.stationName} · {STATION_INFO.firmwareVersion} · JSN-SR04T V3.0 + DS18B20
        </span>
        <span>
          Demo Mode (Simulated Mamala Bridge Telemetry) · Role: {ROLE_LABELS[userRole]}
        </span>
      </footer>

      <LoginPreviewModal
        open={loginOpen}
        currentRole={userRole}
        onSelectRole={setUserRole}
        onClose={() => setLoginOpen(false)}
      />
    </div>
  );
}

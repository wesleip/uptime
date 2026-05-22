import { IconLayoutDashboard, IconChartBar, IconUsers, IconSettings, IconActivity, IconChartArrows, IconStatusChange, IconBell, IconClipboardList, IconBook2, IconAlertTriangle, IconMapPin } from "@tabler/icons-react";

export const DashboardIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconLayoutDashboard className={className} stroke={1} />
);

export const ArrowIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconChartArrows className={className} stroke={1} />
);

export const AnalyticsIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconChartBar className={className} stroke={1} />
);

export const UsersIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconUsers className={className} stroke={1} />
);

export const SettingsIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconSettings className={className} stroke={1} />
);

export const ActivityIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconActivity className={className} stroke={1} />
);

export const StatusPageIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconStatusChange className={className} stroke={1} />
);

export const AlertsIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconBell className={className} stroke={1} />
);

export const AuditIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconClipboardList className={className} stroke={1} />
);

export const DocsIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconBook2 className={className} stroke={1} />
);

export const EscalationIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconAlertTriangle className={className} stroke={1} />
);

export const LocationsIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconMapPin className={className} stroke={1} />
);

export { IconChartBar };

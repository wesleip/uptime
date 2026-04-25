import {
  IconBell,
  IconSearch,
  IconChevronDown,
  IconX,
  IconLogout,
  IconSwitchHorizontal,
  IconSun,
  IconMoon,
} from "@tabler/icons-react";

export const BellIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconBell className={className} stroke={1} />
);

export const MenuIcon = ({ className = "w-6 h-6" }: { className?: string }) => (
  <IconSwitchHorizontal className={className} stroke={1} />
);

export const SearchIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconSearch className={className} stroke={1} />
);

export const ChevronDownIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconChevronDown className={className} stroke={1} />
);

export const CloseIcon = ({ className = "w-6 h-6" }: { className?: string }) => (
  <IconX className={className} stroke={1} />
);

export const ExitIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconLogout className={className} stroke={1} />
);

export const SunIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconSun className={className} stroke={1.5} />
);

export const MoonIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <IconMoon className={className} stroke={1.5} />
);

import { IconCircleMinus, IconCircleChevronRight, IconCircleArrowDown, IconCircleArrowUp, IconCircleCheck, IconX, IconAlertTriangle, IconActivity, IconServerBolt, IconPlayerPause, IconPencil, IconTrash, IconPlayerPlay } from "@tabler/icons-react";

// Ícones de Status
export const StatusUp = ({ className = "w-3 h-3 text-green-500" }: { className?: string }) => (
  <IconCircleCheck className={className} stroke={1}/>
);
export const StatusDown = ({ className = "w-3 h-3 text-red-500" }: { className?: string }) => (
  <IconX className={className} stroke={1} />
);
export const StatusDegraded = ({ className = "w-3 h-3 text-yellow-400" }: { className?: string }) => (
  <IconAlertTriangle className={className} stroke={1} />
);

export const ActivityIcon =({className = "w-3 h-3 text-green-500" }: { className?: string }) => (
  <IconActivity className={className} stroke={1} />
);

export const TotalServer =({className = "w-3 h-3 text-green-500" }: { className?: string }) => (
  <IconServerBolt className={className} stroke={1} />
);

export const ServicePaused =({className = "w-5 h-5 text-white" }: { className?: string }) => (
  <IconPlayerPause className={className} stroke={1} />
);

export const ServiceResumed =({className = "w-5 h-5 text-white" }: { className?: string }) => (
  <IconPlayerPlay className={className} stroke={1} />
);

export const Edit =({className = "w-5 h-5 text-white" }: { className?: string }) => (
  <IconPencil className={className} stroke={1} />
);

export const Delete =({className = "w-5 h-5 text-white" }: { className?: string }) => (
  <IconTrash className={className} stroke={1} />
);

export const Start =({className = "w-5 h-5 text-sky-600" }: { className?: string}) => (
  <IconCircleChevronRight className={className} stroke={2} />
);

export const Resumed =({className = "w-5 h-5 text-green-400" }: { className?: string}) => (
  <IconCircleChevronRight className={className} stroke={2} />
);

export const Up =({className = "w-5 h-5 text-green-500" }: { className?: string}) => (
  <IconCircleArrowUp className={className} stroke={2} />
);

export const Down =({className = "w-5 h-5 text-red-500 " }: { className?: string}) => (
  <IconCircleArrowDown className={className} stroke={2} />
);

export const Stop =({className = "w-5 h-5 text-warning " }: { className?: string}) => (
  <IconCircleMinus className={className} stroke={2} />
);

// Ícones de Status 
export const CheckCircleIcon = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.5}
      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
    />
  </svg>
);

export const XCircleIcon = ({ className = "w-16 h-16" }: { className?: string }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.5}
      d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
    />
  </svg>
);

export const ExclamationCircleIcon = ({ className = "w-16 h-16" }: { className?: string }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.5}
      d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
    />
  </svg>
);

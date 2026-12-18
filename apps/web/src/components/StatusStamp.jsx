import {
  AlertTriangle,
  CheckCircle2,
  FileQuestion,
  Info,
  OctagonAlert
} from 'lucide-react';
import styles from './StatusStamp.module.css';

const VARIANT_CONFIG = {
  PASS: { className: styles.pass, Icon: CheckCircle2, label: 'PASS' },
  HOLD: { className: styles.hold, Icon: OctagonAlert, label: 'HOLD' },
  BLOCK: { className: styles.hold, Icon: OctagonAlert, label: 'BLOCK' },
  WARN: { className: styles.warn, Icon: AlertTriangle, label: 'WARN' },
  INFO: { className: styles.info, Icon: Info, label: 'INFO' },
  WAIVED: { className: styles.neutral, Icon: CheckCircle2, label: 'WAIVED' },
  NO_FILE: { className: styles.neutral, Icon: FileQuestion, label: 'No file yet' }
};

export function StatusStamp({ status, text }) {
  const config = VARIANT_CONFIG[status] || VARIANT_CONFIG.INFO;
  const Icon = config.Icon;
  return (
    <span className={`${styles.stamp} ${config.className}`}>
      <Icon size={14} aria-hidden="true" />
      <span>{text || config.label}</span>
    </span>
  );
}

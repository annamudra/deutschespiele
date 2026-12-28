import { Component } from 'react';
import { AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';

export default class GameErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { title, desc, reloadLabel, backLabel, onBack } = this.props;

    return (
      <div
        className="glass-panel animate-pop"
        style={{
          maxWidth: 560,
          margin: '24px auto',
          padding: '32px 24px',
          textAlign: 'center',
          borderColor: 'rgba(251, 113, 133, 0.42)',
        }}
      >
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: 16,
            margin: '0 auto 14px',
            background: 'rgba(251, 113, 133, 0.14)',
            border: '1px solid rgba(251, 113, 133, 0.4)',
            color: '#fb7185',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AlertTriangle size={26} />
        </div>
        <h3 style={{ margin: '0 0 8px', fontSize: '1.22rem' }}>{title}</h3>
        <p style={{ margin: '0 auto 22px', maxWidth: 440, color: 'var(--text-muted)', lineHeight: 1.55, fontSize: '0.92rem' }}>
          {desc}
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-primary"
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={16} /> {reloadLabel}
          </button>
          {onBack && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                this.setState({ hasError: false });
                onBack();
              }}
            >
              <ArrowLeft size={16} /> {backLabel}
            </button>
          )}
        </div>
      </div>
    );
  }
}

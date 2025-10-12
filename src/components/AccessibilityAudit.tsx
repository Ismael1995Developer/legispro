'use client';

import { useEffect } from 'react';

export default function AccessibilityAudit() {
  useEffect(() => {
    // Só executar em desenvolvimento
    if (process.env.NODE_ENV !== 'development') return;

    const runAxeAudit = async () => {
      try {
        const axe = await import('@axe-core/react');
        const React = await import('react');
        axe.default(React.default, 1000, 1000); // Delay de 1 segundo
      } catch (error) {
        console.log('Axe-core não disponível:', error);
      }
    };

    runAxeAudit();
  }, []);

  return null;
}

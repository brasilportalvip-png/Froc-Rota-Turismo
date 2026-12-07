import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  nome: string;
  children: ReactNode;
}

interface State {
  falhou: boolean;
}

/**
 * Isola um bloco opcional da página (ex.: links de parceiros afiliados).
 * Se ele der erro, só ele some: o resto da tela do destino continua funcionando.
 */
export class BlocoSeguro extends Component<Props, State> {
  public state: State = { falhou: false };

  public static getDerivedStateFromError(): State {
    return { falhou: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Froc Rota: bloco "${this.props.nome}" desativado por erro`, error, info);
  }

  public render() {
    return this.state.falhou ? null : this.props.children;
  }
}

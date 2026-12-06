/**
 * Abstração do relógio (DIP). As regras de horário (RN01, RN02, RN04, RN06) dependem
 * de "agora"; nos testes usamos um relógio fixo para que o resultado não dependa do
 * dia/hora em que o teste roda.
 */
export interface Relogio {
  agora(): Date;
}

export class RelogioDoSistema implements Relogio {
  agora() {
    return new Date();
  }
}

export class RelogioFixo implements Relogio {
  constructor(private instante: Date) {}
  agora() {
    return new Date(this.instante);
  }
  definir(instante: Date) {
    this.instante = instante;
  }
  avancarMinutos(min: number) {
    this.instante = new Date(this.instante.getTime() + min * 60_000);
  }
}

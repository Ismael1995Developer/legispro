"use client";

import { useState } from "react";

interface CalculadoraData {
  salario: number;
  dataAdmissao: string;
  dataDemissao: string;
  avisoPrevio: boolean;
  feriasVencidas: number;
  decimoTerceiro: number;
  multaFGTS: boolean;
}

export default function CalculadoraVerbas() {
  const [dados, setDados] = useState<CalculadoraData>({
    salario: 0,
    dataAdmissao: "",
    dataDemissao: "",
    avisoPrevio: false,
    feriasVencidas: 0,
    decimoTerceiro: 0,
    multaFGTS: false,
  });

  const [resultado, setResultado] = useState<{
    tempoTrabalho: number;
    salarioProporcional: number;
    feriasProporcionais: number;
    decimoTerceiroProporcional: number;
    fgts: number;
    multaFGTSValor: number;
    avisoPrevioValor: number;
    feriasVencidasValor: number;
    decimoTerceiroVencidoValor: number;
    total: number;
  } | null>(null);

  const calcularVerbas = () => {
    const {
      salario,
      dataAdmissao,
      dataDemissao,
      avisoPrevio,
      feriasVencidas,
      decimoTerceiro,
      multaFGTS,
    } = dados;

    if (!salario || !dataAdmissao || !dataDemissao) {
      alert("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    const inicio = new Date(dataAdmissao);
    const fim = new Date(dataDemissao);
    const tempoTrabalho = Math.ceil(
      (fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24 * 30),
    );

    // Cálculos básicos
    const salarioProporcional = salario;
    const feriasProporcionais = (salario / 12) * (tempoTrabalho / 12);
    const decimoTerceiroProporcional = (salario / 12) * (tempoTrabalho / 12);
    const fgts = salario * 0.08 * tempoTrabalho;
    const multaFGTSValor = multaFGTS ? fgts * 0.4 : 0;
    const avisoPrevioValor = avisoPrevio ? salario : 0;
    const feriasVencidasValor = feriasVencidas * salario;
    const decimoTerceiroVencidoValor = decimoTerceiro * (salario / 12);

    const total =
      salarioProporcional +
      feriasProporcionais +
      decimoTerceiroProporcional +
      fgts +
      multaFGTSValor +
      avisoPrevioValor +
      feriasVencidasValor +
      decimoTerceiroVencidoValor;

    setResultado({
      tempoTrabalho,
      salarioProporcional,
      feriasProporcionais,
      decimoTerceiroProporcional,
      fgts,
      multaFGTSValor,
      avisoPrevioValor,
      feriasVencidasValor,
      decimoTerceiroVencidoValor,
      total,
    });
  };

  const formatarMoeda = (valor: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(valor);
  };

  return (
    <section className="py-24 bg-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-primary-dark mb-6">
            Calculadora de Verbas Rescisórias
          </h2>
          <p className="text-lg sm:text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed">
            Calcule suas verbas rescisórias de forma rápida. Esta ferramenta é
            apenas para estimativa. Para um cálculo preciso, consulte um
            advogado especializado.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          {/* Formulário */}
          <div className="bg-neutral-cream rounded-2xl p-8">
            <h2 className="text-2xl font-bold text-primary-dark mb-6">
              Dados do Trabalhador
            </h2>

            <div className="space-y-6">
              <div>
                <label
                  htmlFor="salario"
                  className="block text-sm font-semibold text-gray-700 mb-2"
                >
                  Salário Atual *
                </label>
                <input
                  id="salario"
                  type="number"
                  value={dados.salario}
                  onChange={(e) =>
                    setDados({ ...dados, salario: Number(e.target.value) })
                  }
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  placeholder="Ex: 3000"
                  aria-label="Digite o salário atual"
                />
              </div>

              <div>
                <label
                  htmlFor="dataAdmissao"
                  className="block text-sm font-semibold text-gray-700 mb-2"
                >
                  Data de Admissão *
                </label>
                <input
                  id="dataAdmissao"
                  type="date"
                  value={dados.dataAdmissao}
                  onChange={(e) =>
                    setDados({ ...dados, dataAdmissao: e.target.value })
                  }
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  aria-label="Selecione a data de admissão"
                />
              </div>

              <div>
                <label
                  htmlFor="dataDemissao"
                  className="block text-sm font-semibold text-gray-700 mb-2"
                >
                  Data de Demissão *
                </label>
                <input
                  id="dataDemissao"
                  type="date"
                  value={dados.dataDemissao}
                  onChange={(e) =>
                    setDados({ ...dados, dataDemissao: e.target.value })
                  }
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  aria-label="Selecione a data de demissão"
                />
              </div>

              <div className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  id="avisoPrevio"
                  checked={dados.avisoPrevio}
                  onChange={(e) =>
                    setDados({ ...dados, avisoPrevio: e.target.checked })
                  }
                  className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                />
                <label
                  htmlFor="avisoPrevio"
                  className="text-sm font-semibold text-gray-700"
                >
                  Aviso prévio trabalhado
                </label>
              </div>

              <div>
                <label
                  htmlFor="feriasVencidas"
                  className="block text-sm font-semibold text-gray-700 mb-2"
                >
                  Férias Vencidas (períodos)
                </label>
                <input
                  id="feriasVencidas"
                  type="number"
                  value={dados.feriasVencidas}
                  onChange={(e) =>
                    setDados({
                      ...dados,
                      feriasVencidas: Number(e.target.value),
                    })
                  }
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  placeholder="Ex: 2"
                  aria-label="Digite o número de períodos de férias vencidas"
                />
              </div>

              <div>
                <label
                  htmlFor="decimoTerceiro"
                  className="block text-sm font-semibold text-gray-700 mb-2"
                >
                  13º Salário Vencido (períodos)
                </label>
                <input
                  id="decimoTerceiro"
                  type="number"
                  value={dados.decimoTerceiro}
                  onChange={(e) =>
                    setDados({
                      ...dados,
                      decimoTerceiro: Number(e.target.value),
                    })
                  }
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  placeholder="Ex: 1"
                  aria-label="Digite o número de períodos de 13º salário vencido"
                />
              </div>

              <div className="flex items-center space-x-3">
                <input
                  type="checkbox"
                  id="multaFGTS"
                  checked={dados.multaFGTS}
                  onChange={(e) =>
                    setDados({ ...dados, multaFGTS: e.target.checked })
                  }
                  className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                />
                <label
                  htmlFor="multaFGTS"
                  className="text-sm font-semibold text-gray-700"
                >
                  Demissão sem justa causa (multa FGTS)
                </label>
              </div>

              <button
                onClick={calcularVerbas}
                className="w-full bg-primary text-white py-4 px-6 rounded-xl font-bold text-lg hover:bg-primary-dark transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-1"
                aria-label="Calcular verbas rescisórias com os dados fornecidos"
              >
                Calcular Verbas
              </button>
            </div>
          </div>

          {/* Resultado */}
          <div className="bg-primary text-white rounded-2xl p-8">
            <h2 className="text-2xl font-bold mb-6">Resultado do Cálculo</h2>

            {resultado ? (
              <div className="space-y-4">
                <div className="bg-white/10 rounded-lg p-4">
                  <div className="text-sm text-neutral-light mb-1">
                    Tempo de Trabalho
                  </div>
                  <div className="text-xl font-bold">
                    {resultado.tempoTrabalho} meses
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-neutral-light">
                      Salário Proporcional:
                    </span>
                    <span className="font-semibold">
                      {formatarMoeda(resultado.salarioProporcional)}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-neutral-light">
                      Férias Proporcionais:
                    </span>
                    <span className="font-semibold">
                      {formatarMoeda(resultado.feriasProporcionais)}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-neutral-light">
                      13º Salário Proporcional:
                    </span>
                    <span className="font-semibold">
                      {formatarMoeda(resultado.decimoTerceiroProporcional)}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-neutral-light">FGTS:</span>
                    <span className="font-semibold">
                      {formatarMoeda(resultado.fgts)}
                    </span>
                  </div>

                  {resultado.multaFGTSValor > 0 && (
                    <div className="flex justify-between">
                      <span className="text-neutral-light">
                        Multa FGTS (40%):
                      </span>
                      <span className="font-semibold">
                        {formatarMoeda(resultado.multaFGTSValor)}
                      </span>
                    </div>
                  )}

                  {resultado.avisoPrevioValor > 0 && (
                    <div className="flex justify-between">
                      <span className="text-neutral-light">Aviso Prévio:</span>
                      <span className="font-semibold">
                        {formatarMoeda(resultado.avisoPrevioValor)}
                      </span>
                    </div>
                  )}

                  {resultado.feriasVencidasValor > 0 && (
                    <div className="flex justify-between">
                      <span className="text-neutral-light">
                        Férias Vencidas:
                      </span>
                      <span className="font-semibold">
                        {formatarMoeda(resultado.feriasVencidasValor)}
                      </span>
                    </div>
                  )}

                  {resultado.decimoTerceiroVencidoValor > 0 && (
                    <div className="flex justify-between">
                      <span className="text-neutral-light">13º Vencido:</span>
                      <span className="font-semibold">
                        {formatarMoeda(resultado.decimoTerceiroVencidoValor)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="border-t border-white/20 pt-4 mt-6">
                  <div className="flex justify-between text-xl font-bold">
                    <span>TOTAL:</span>
                    <span className="text-secondary">
                      {formatarMoeda(resultado.total)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <div className="text-neutral-light text-lg">
                  Preencha os dados ao lado para calcular suas verbas
                  rescisórias
                </div>
              </div>
            )}

            <div className="mt-8 p-4 bg-white/10 rounded-lg">
              <p className="text-sm text-neutral-light text-center">
                ⚠️ Este cálculo é apenas uma estimativa. Para um cálculo preciso
                e personalizado, consulte um advogado especializado.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

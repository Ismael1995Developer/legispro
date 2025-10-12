"use client";

import { useState } from "react";

export default function SocialShareTest() {
  const [url, setUrl] = useState("https://karinepaulino.com.br");
  const [title, setTitle] = useState(
    "Dra. Karine Paulino - Advogada Caxias do Sul",
  );
  const [description, setDescription] = useState(
    "Advogada atuante em Direito do Trabalho, Família e Criminal. Consulta jurídica personalizada.",
  );

  const shareLinks = [
    {
      name: "Facebook",
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      icon: "📘",
    },
    {
      name: "WhatsApp",
      url: `https://wa.me/?text=${encodeURIComponent(`${title} - ${url}`)}`,
      icon: "📱",
    },
    {
      name: "Twitter",
      url: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
      icon: "🐦",
    },
    {
      name: "LinkedIn",
      url: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      icon: "💼",
    },
    {
      name: "Telegram",
      url: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
      icon: "✈️",
    },
  ];

  const testLinks = [
    {
      name: "Facebook Debugger",
      url: "https://developers.facebook.com/tools/debug/",
      description: "Teste como aparece no Facebook",
    },
    {
      name: "Twitter Card Validator",
      url: "https://cards-dev.twitter.com/validator",
      description: "Teste como aparece no Twitter",
    },
    {
      name: "LinkedIn Post Inspector",
      url: "https://www.linkedin.com/post-inspector/",
      description: "Teste como aparece no LinkedIn",
    },
    {
      name: "OpenGraph.xyz",
      url: "https://www.opengraph.xyz/",
      description: "Visualizador geral de Open Graph",
    },
  ];

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">
        🧪 Teste de Compartilhamento Social
      </h2>

      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <h3 className="text-lg font-semibold text-gray-800 mb-4">
            Configuração do Link
          </h3>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                URL
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Título
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Descrição
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-lg font-semibold text-gray-800 mb-4">
            Compartilhar
          </h3>

          <div className="space-y-3">
            {shareLinks.map((link) => (
              <a
                key={link.name}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <span className="text-2xl mr-3">{link.icon}</span>
                <span className="font-medium text-gray-800">{link.name}</span>
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          🛠️ Ferramentas de Teste
        </h3>

        <div className="grid md:grid-cols-2 gap-4">
          {testLinks.map((link) => (
            <a
              key={link.name}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block p-4 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
            >
              <div className="font-medium text-blue-900">{link.name}</div>
              <div className="text-sm text-blue-700 mt-1">
                {link.description}
              </div>
            </a>
          ))}
        </div>
      </div>

      <div className="mt-6 p-4 bg-yellow-50 rounded-lg">
        <h4 className="font-medium text-yellow-800 mb-2">📝 Próximos Passos</h4>
        <ol className="text-sm text-yellow-700 space-y-1">
          <li>1. Crie as imagens sociais conforme as especificações</li>
          <li>
            2. Coloque as imagens na pasta <code>website/public/images/</code>
          </li>
          <li>3. Teste o compartilhamento usando as ferramentas acima</li>
          <li>4. Compartilhe o link em diferentes redes sociais</li>
        </ol>
      </div>
    </div>
  );
}

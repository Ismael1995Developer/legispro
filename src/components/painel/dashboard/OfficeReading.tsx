export default function OfficeReading({ lines }: { lines: string[] }) {
  return (
    <section className="dash-card rounded-xl border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-900">
        Leitura do escritório
      </h2>
      <ul className="mt-3 space-y-2">
        {lines.map((line) => (
          <li key={line} className="text-sm text-gray-700">
            {line}
          </li>
        ))}
      </ul>
    </section>
  );
}

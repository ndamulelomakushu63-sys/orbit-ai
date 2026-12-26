import React from 'react';
import { EditorialPageDoc } from '../../data/editorialPagesData';
import { GuideTable } from '../../data/guideHelpers';

export const EditorialTableBlock: React.FC<{ table: GuideTable }> = ({ table }) => (
  <div className="my-5 overflow-x-auto border border-neutral-200 rounded-lg">
    <table className="w-full text-left border-collapse text-[13.5px] leading-relaxed">
      {table.caption && (
        <caption className="text-left text-xs font-medium text-neutral-600 px-4 py-2.5 border-b border-neutral-200 bg-neutral-50/70">
          {table.caption}
        </caption>
      )}
      <thead>
        <tr className="border-b border-neutral-200 bg-neutral-50">
          {table.headers.map((header, idx) => (
            <th
              key={idx}
              scope="col"
              className="px-4 py-2.5 font-semibold text-neutral-950 whitespace-nowrap"
            >
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row, rIdx) => (
          <tr
            key={rIdx}
            className={rIdx < table.rows.length - 1 ? 'border-b border-neutral-200/80' : ''}
          >
            {row.map((cell, cIdx) => (
              <td
                key={cIdx}
                className={`px-4 py-2.5 align-top text-neutral-800 ${
                  cIdx === 0 ? 'font-medium text-neutral-950' : ''
                }`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const EditorialDocumentView: React.FC<{
  doc: EditorialPageDoc;
  topSlot?: React.ReactNode;
  bottomSlot?: React.ReactNode;
}> = ({ doc, topSlot, bottomSlot }) => (
  <article className="max-w-[740px] mx-auto text-[15.5px] leading-[1.72] text-neutral-900">
    <header className="pb-6 mb-8 border-b border-neutral-200 space-y-3">
      <p className="text-xs font-semibold tracking-wide uppercase text-neutral-500">
        {doc.eyebrow}
      </p>
      <h1 className="text-[28px] sm:text-[34px] font-semibold leading-[1.2] tracking-[-0.02em] text-neutral-950">
        {doc.title}
      </h1>
      <p className="text-[16px] leading-[1.6] text-neutral-700">
        {doc.subtitle}
      </p>
      <p className="text-xs text-neutral-500 pt-1">
        {doc.updatedLine}
      </p>
    </header>

    {topSlot && <div className="mb-8">{topSlot}</div>}

    <div className="space-y-9">
      {doc.sections.map((section, idx) => (
        <section
          key={idx}
          className={idx > 0 ? 'pt-7 border-t border-neutral-200/70 space-y-3.5' : 'space-y-3.5'}
        >
          <h2 className="text-[20px] sm:text-[22px] font-semibold leading-[1.3] tracking-[-0.015em] text-neutral-950">
            {section.heading}
          </h2>

          {section.paragraphs.map((p, pIdx) => (
            <p key={pIdx} className="text-neutral-900">
              {p}
            </p>
          ))}

          {section.listItems && section.listItems.length > 0 && (
            <ul className="list-disc pl-5 space-y-2 text-neutral-900">
              {section.listItems.map((item, lIdx) => (
                <li key={lIdx}>{item}</li>
              ))}
            </ul>
          )}

          {section.orderedItems && section.orderedItems.length > 0 && (
            <ol className="list-decimal pl-5 space-y-2 text-neutral-900">
              {section.orderedItems.map((item, oIdx) => (
                <li key={oIdx}>{item}</li>
              ))}
            </ol>
          )}

          {section.table && <EditorialTableBlock table={section.table} />}

          {section.note && (
            <aside className="pl-4 py-1 border-l-2 border-neutral-400 text-[14px] leading-[1.65] text-neutral-700">
              <strong className="text-neutral-950">{section.note.label}: </strong>
              {section.note.text}
            </aside>
          )}
        </section>
      ))}
    </div>

    {bottomSlot && <div className="mt-10 pt-6 border-t border-neutral-200">{bottomSlot}</div>}
  </article>
);

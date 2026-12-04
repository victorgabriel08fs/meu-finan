"use client";

import { X } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  actionErrorMessage,
  NETWORK_ERROR,
} from "@/components/transactions/action-result";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { searchResultsLabel } from "@/lib/journal/labels";
import {
  JOURNAL_SEARCH_DEBOUNCE_MS,
  JOURNAL_SEARCH_MAX,
} from "@/lib/journal/rules";
import { searchTerms } from "@/lib/journal/search";
import { searchJournalAction } from "@/server/actions/journal";
import type { JournalSearchHit } from "@/server/domain/journal";
import { JournalEntryRow } from "./journal-entry-row";
import { REDUCED_FADE_MS, RESULTS_SWAP_MS } from "./motion";

type Results = { key: string; hits: JournalSearchHit[]; capped: boolean };

/**
 * "Buscar no diário": the search runs on the server by action, so the term
 * never reaches the URL. While there is no search (under two useful
 * characters) the list (`children`) shows; the results replace it. Esc clears.
 */
export function JournalSearch({
  today,
  children,
}: {
  today: string;
  children: ReactNode;
}) {
  const inputId = useId();
  const reduce = useReducedMotion() === true;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const terms = searchTerms(query);
  const key = terms.join(" ");
  const active = terms.length > 0;
  const tooShort = !active && query.trim() !== "";

  useEffect(() => {
    if (!key) {
      request.current += 1;
      setResults(null);
      setBusy(false);
      return;
    }
    const id = ++request.current;
    const timer = setTimeout(async () => {
      setBusy(true);
      let failure: string | null = null;
      try {
        const result = await searchJournalAction({ q: key });
        if (id !== request.current) return;
        failure = actionErrorMessage(result);
        if (!failure && result?.data) {
          setResults({ key, ...result.data });
        }
      } catch {
        if (id !== request.current) return;
        failure = NETWORK_ERROR;
      }
      setBusy(false);
      if (failure) toast(failure);
    }, JOURNAL_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key]);

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && query) {
      event.preventDefault();
      setQuery("");
    }
  }

  const fade = {
    duration: (reduce ? REDUCED_FADE_MS : RESULTS_SWAP_MS) / 1000,
  };
  const showResults = active && results !== null;

  return (
    <div className="flex flex-col gap-5">
      <search className="flex flex-col gap-2">
        <Label htmlFor={inputId} className="text-caption">
          Buscar no diário
        </Label>
        <div className="relative">
          <Input
            id={inputId}
            type="search"
            value={query}
            maxLength={JOURNAL_SEARCH_MAX}
            placeholder="Palavra ou frase"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            className="pr-12 [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <IconButton
              label="Limpar busca"
              onClick={() => setQuery("")}
              className="absolute top-1/2 right-1 -translate-y-1/2 [&_svg]:size-5"
            >
              <X aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
        {tooShort ? (
          <p className="text-caption text-fg-3">Digite ao menos 2 letras.</p>
        ) : null}
      </search>
      <div aria-busy={busy || undefined}>
        <AnimatePresence mode="popLayout" initial={false}>
          {showResults ? (
            <m.div
              key={`results-${results.key}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fade}
              className="flex flex-col gap-3"
            >
              <output className="block text-callout font-semibold text-fg-2">
                {results.hits.length === 0
                  ? "Nada encontrado."
                  : searchResultsLabel(results.hits.length, results.capped)}
              </output>
              {results.hits.length === 0 ? (
                <p className="text-callout text-fg-2">
                  Confira a grafia ou tente outra palavra.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {results.hits.map((hit) => (
                    <li key={hit.day}>
                      <JournalEntryRow
                        day={hit.day}
                        today={today}
                        mood={hit.mood}
                        excerpt={{
                          kind: "snippet",
                          field: hit.field,
                          text: hit.text,
                          ranges: hit.ranges,
                          cutStart: hit.cutStart,
                          cutEnd: hit.cutEnd,
                        }}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </m.div>
          ) : (
            <m.div
              key="list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fade}
            >
              {children}
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

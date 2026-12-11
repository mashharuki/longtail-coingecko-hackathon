import { Flex } from "lism-css/react";
import { useState } from "react";
import { useI18n } from "../i18n/react.tsx";

interface Props {
  busy: boolean;
  onScout: (query: string) => void;
}

export function ScoutForm({ busy, onScout }: Props) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  return (
    <Flex
      as="form"
      className="c--scoutForm"
      g="10"
      onSubmit={(e) => {
        e.preventDefault();
        if (query.trim()) onScout(query.trim());
      }}
    >
      <input
        className="c--input"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("form.placeholder")}
        aria-label={t("form.placeholder")}
      />
      <button className="c--button" type="submit" disabled={busy || !query.trim()}>
        {t("form.submit")}
      </button>
    </Flex>
  );
}

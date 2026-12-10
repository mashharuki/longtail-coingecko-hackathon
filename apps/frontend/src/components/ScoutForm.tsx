import { Flex } from "lism-css/react";
import { useState } from "react";

interface Props {
  busy: boolean;
  onScout: (query: string) => void;
}

export function ScoutForm({ busy, onScout }: Props) {
  const [query, setQuery] = useState("");
  return (
    <Flex
      as="form"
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
        placeholder="銘柄名またはアドレス"
        aria-label="銘柄名またはアドレス"
      />
      <button className="c--button" type="submit" disabled={busy || !query.trim()}>
        スカウト
      </button>
    </Flex>
  );
}

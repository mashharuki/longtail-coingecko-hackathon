import { Stack, Text } from "lism-css/react";
import { useEffect, useRef } from "react";
import { useI18n } from "../i18n/react.tsx";
import type { PushNotice } from "../lib/push-notice.ts";

export function PushNoticePanel({ notice }: { notice: PushNotice }) {
  const { t, pct, dateTime } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <Stack as="section" aria-labelledby="push-reason" bgc="base-2" bdrs="20" p="20" g="5">
      <h3 id="push-reason" ref={heading} tabIndex={-1} className="-fw:bold">
        {t(`push.notice.${notice.severity}`)}
      </h3>
      <Text>{t(`push.reason.${notice.kind}`, { percent: pct(notice.percent) })}</Text>
      <Text fz="xs" c="text-2">
        {dateTime(new Date(notice.at).toISOString())}
      </Text>
    </Stack>
  );
}

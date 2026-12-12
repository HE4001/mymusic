export function Brand() {
  return <div className="brand"><img src="/logo.svg" alt="" />云端音乐</div>;
}

export function RecordSleeve() {
  return (
    <div className="record" aria-hidden="true">
      <div className="vinyl" />
      <img src="/cover.svg" alt="" />
    </div>
  );
}

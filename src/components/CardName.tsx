/**
 * The business's name in capitals on its gift card and member card; smaller when it is long.
 * No cn() here: tailwind-merge drops leading-none when a text size comes after it.
 */
export default function CardName({ name, className, longClassName }: { name: string; className: string; longClassName: string }) {
  return (
    <p className={`font-serif leading-none tracking-wide ${name.length > 10 ? `line-clamp-2 break-words ${longClassName}` : className}`}>
      {name.toLocaleUpperCase("nb")}
    </p>
  );
}

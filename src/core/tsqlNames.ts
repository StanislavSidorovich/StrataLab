// How the editor writes a name it completes in T-SQL: as it is, in [brackets] only where SQL Server needs them (a space or another
// sign in it, a digit first, a reserved word). Capital letters need nothing there, unlike in PostgreSQL. Pure.
import type { SQLNamespace } from '@codemirror/lang-sql'

// https://learn.microsoft.com/en-us/sql/t-sql/language-elements/reserved-keywords-transact-sql
const RESERVED = new Set(`add all alter and any as asc authorization backup begin between break browse bulk by cascade case check
checkpoint close clustered coalesce collate column commit compute constraint contains containstable continue convert create cross
current current_date current_time current_timestamp current_user cursor database dbcc deallocate declare default delete deny desc
disk distinct distributed double drop dump else end errlvl escape except exec execute exists exit external fetch file fillfactor for
foreign freetext freetexttable from full function goto grant group having holdlock identity identity_insert identitycol if in index
inner insert intersect into is join key kill left like lineno load merge national nocheck nonclustered not null nullif of off offsets
on open opendatasource openquery openrowset openxml option or order outer over percent pivot plan precision primary print proc
procedure public raiserror read readtext reconfigure references replication restore restrict return revert revoke right rollback
rowcount rowguidcol rule save schema securityaudit select semantickeyphrasetable semanticsimilaritydetailstable
semanticsimilaritytable session_user set setuser shutdown some statistics system_user table tablesample textsize then to top tran
transaction trigger truncate try_convert tsequal union unique unpivot update updatetext use user values varying view waitfor when
where while with within writetext`.split(/\s+/))

export const needsBrackets = (name: string) => !/^[\p{L}_#][\p{L}\p{N}_@#$]*$/u.test(name) || RESERVED.has(name.toLowerCase())

const completion = (name: string, type: string) => (needsBrackets(name) ? { label: name, type, apply: `[${name.replace(/]/g, ']]')}]` } : { label: name, type })

type Schema = Record<string, string[] | Record<string, string[]>>

/** `completionSchema` with every name as a completion of its own, so that the library does not quote a name for its capitals. */
export function tsqlSchema(schema: Schema): SQLNamespace {
  const out: Record<string, SQLNamespace> = {}
  for (const [name, inside] of Object.entries(schema))
    // a dot in a key of the library means a level below
    out[name.replace(/\./g, '\\.')] = { self: completion(name, 'type'), children: Array.isArray(inside) ? inside.map((c) => completion(c, 'property')) : tsqlSchema(inside) }
  return out
}

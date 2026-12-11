// One query parameter as a string: a repeated key (?name=a&name=b) arrives as an array, so take the first value.
export const param = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

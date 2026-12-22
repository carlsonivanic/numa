import { createContext, useContext } from 'react'

export const ShellContext = createContext({ openSearch: () => {}, openNew: () => {} })
export const useShell = () => useContext(ShellContext)

export function RemnawaveLogo({ style, ...props }: React.ComponentProps<'svg'>) {
    return (
        <svg
            fill="none"
            style={{ ...style }}
            viewBox="0 0 16 16"
            xmlns="http://www.w3.org/2000/svg"
            {...props}
        >
            <path d="M1.5 4.5 4.5 12 8 7 11.5 12 14.5 4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    )
}
